import { Server } from 'socket.io';
import { config } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { verifyToken } from '../utils/jwt.js';
import { extractBearerToken } from '../middleware/auth.js';

/**
 * Initialise le serveur temps réel Socket.IO avec authentification JWT obligatoire.
 * Chaque socket rejoint automatiquement les salles de sa classe et sa salle personnelle.
 */
export function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: config.clientOrigin },
  });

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
    socket.join(`user:${id}`);

    socket.emit('bienvenue', {
      message: `Connecté en temps réel (${nom})`,
      user: { id, nom, role, classeId },
    });
  });

  return io;
}
