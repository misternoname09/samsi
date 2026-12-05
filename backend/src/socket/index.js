import { Server } from 'socket.io';
import { ZodError } from 'zod';
import { config } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { ROLES } from '../db/constants.js';
import { verifyToken } from '../utils/jwt.js';
import { extractBearerToken } from '../middleware/auth.js';
import { AppError } from '../utils/AppError.js';
import { serializeMessage } from '../utils/serializers.js';
import { assertSalonAccess, createSalonMessage } from '../services/messages.js';
import {
  assertPeerInSameClass,
  createDirectMessage,
  markConversationAsRead,
} from '../services/directMessages.js';

function formatSocketError(err) {
  if (err instanceof ZodError) {
    return err.issues[0]?.message ?? 'Données invalides.';
  }
  if (err instanceof AppError) {
    return err.message;
  }
  return 'Erreur interne du serveur.';
}

/**
 * Initialise le serveur temps réel Socket.IO avec authentification JWT obligatoire.
 * Chaque socket rejoint sa classe, sa room personnelle, puis les salons autorisés.
 */
export function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: config.clientOrigin },
  });

  // Suivi de présence en ligne par classe : classeId -> Map<userId, nbSocketsOuverts>
  const onlineByClass = new Map();

  function getOnlineIds(classeId) {
    const classMap = onlineByClass.get(classeId);
    return classMap ? [...classMap.keys()] : [];
  }

  function addPresence(classeId, userId) {
    let classMap = onlineByClass.get(classeId);
    if (!classMap) {
      classMap = new Map();
      onlineByClass.set(classeId, classMap);
    }
    const prev = classMap.get(userId) ?? 0;
    classMap.set(userId, prev + 1);
    return prev === 0;
  }

  function removePresence(classeId, userId) {
    const classMap = onlineByClass.get(classeId);
    if (!classMap) return false;
    const prev = classMap.get(userId) ?? 0;
    if (prev <= 1) {
      classMap.delete(userId);
      if (classMap.size === 0) onlineByClass.delete(classeId);
      return true;
    }
    classMap.set(userId, prev - 1);
    return false;
  }

  io.getOnlineUserIds = getOnlineIds;

  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        extractBearerToken(socket.handshake.headers?.authorization);

      if (!token) {
        return next(new Error('Authentification requise.'));
      }

      let payload;
      try {
        payload = verifyToken(token);
      } catch {
        return next(new Error('Session invalide ou expirée.'));
      }

      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, nom: true, role: true, classeId: true },
      });

      if (!user) {
        return next(new Error('Compte introuvable.'));
      }

      socket.user = user;
      return next();
    } catch {
      return next(new Error('Erreur d’authentification temps réel.'));
    }
  });

  io.on('connection', (socket) => {
    const { id, nom, role, classeId } = socket.user;
    socket.join(`classe:${classeId}`);
    socket.join(`classe:${classeId}:${role === ROLES.ADMIN ? 'admin' : 'members'}`);
    socket.join(`user:${id}`);

    const becameOnline = addPresence(classeId, id);
    const onlineUserIds = getOnlineIds(classeId);
    if (becameOnline) {
      io.to(`classe:${classeId}`).emit('presence:update', { onlineUserIds });
    } else {
      socket.emit('presence:update', { onlineUserIds });
    }

    socket.emit('bienvenue', {
      message: `Connecté en temps réel (${nom})`,
      user: { id, nom, role, classeId },
    });

    socket.on('presence:get', (ack) => {
      ack?.({ ok: true, onlineUserIds: getOnlineIds(classeId) });
    });

    socket.on('disconnect', () => {
      const wentOffline = removePresence(classeId, id);
      if (wentOffline) {
        io.to(`classe:${classeId}`).emit('presence:update', {
          onlineUserIds: getOnlineIds(classeId),
        });
      }
    });

    socket.on('salon:join', async (salonId, ack) => {
      try {
        if (typeof salonId !== 'string' || !salonId.trim()) {
          throw AppError.badRequest('Identifiant de salon invalide.');
        }
        await assertSalonAccess(salonId, socket.user);
        socket.join(`salon:${salonId}`);
        socket.join(`salon:${salonId}:${role === ROLES.ADMIN ? 'admin' : 'members'}`);
        ack?.({ ok: true, salonId });
      } catch (err) {
        ack?.({ ok: false, error: formatSocketError(err) });
      }
    });

    socket.on('salon:leave', (salonId, ack) => {
      if (typeof salonId === 'string' && salonId.trim()) {
        socket.leave(`salon:${salonId}`);
        socket.leave(`salon:${salonId}:admin`);
        socket.leave(`salon:${salonId}:members`);
      }
      ack?.({ ok: true });
    });

    socket.on('message:send', async (payload, ack) => {
      try {
        if (!payload || typeof payload.salonId !== 'string') {
          throw AppError.badRequest('Salon manquant.');
        }
        const created = await createSalonMessage({
          salonId: payload.salonId,
          user: socket.user,
          input: payload,
          io,
        });
        ack?.({ ok: true, message: serializeMessage(created, socket.user) });
      } catch (err) {
        ack?.({ ok: false, error: formatSocketError(err) });
      }
    });

    socket.on('salon:typing', ({ salonId, typing } = {}) => {
      if (typeof salonId !== 'string' || !socket.rooms.has(`salon:${salonId}`)) return;
      socket.to(`salon:${salonId}`).emit('salon:typing', {
        salonId,
        userId: id,
        nom,
        typing: Boolean(typing),
      });
    });

    socket.on('dm:send', async (payload, ack) => {
      try {
        if (!payload || typeof payload.destinataireId !== 'string') {
          throw AppError.badRequest('Destinataire manquant.');
        }
        const created = await createDirectMessage({
          destinataireId: payload.destinataireId,
          user: socket.user,
          input: payload,
          io,
        });
        ack?.({ ok: true, message: serializeMessage(created, socket.user) });
      } catch (err) {
        ack?.({ ok: false, error: formatSocketError(err) });
      }
    });

    socket.on('dm:read', async ({ peerId } = {}, ack) => {
      try {
        if (typeof peerId !== 'string' || !peerId.trim()) {
          throw AppError.badRequest('Interlocuteur manquant.');
        }
        const result = await markConversationAsRead({
          peerId,
          user: socket.user,
          io,
        });
        ack?.({ ok: true, ...result });
      } catch (err) {
        ack?.({ ok: false, error: formatSocketError(err) });
      }
    });

    socket.on('dm:typing', async ({ destinataireId, typing } = {}) => {
      try {
        if (typeof destinataireId !== 'string' || !destinataireId.trim()) return;
        await assertPeerInSameClass(destinataireId, socket.user);
        io.to(`user:${destinataireId}`).emit('dm:typing', {
          userId: id,
          nom,
          typing: Boolean(typing),
        });
      } catch {
        /* ignoré silencieusement */
      }
    });
  });

  return io;
}
