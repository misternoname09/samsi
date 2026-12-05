import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { ROLES } from '../db/constants.js';
import { authenticate } from '../middleware/auth.js';
import { AppError } from '../utils/AppError.js';
import { serializeMessage } from '../utils/serializers.js';
import { MESSAGE_INCLUDE } from '../services/messages.js';
import { storage } from '../storage/index.js';
import {
  assertPeerInSameClass,
  countUnreadDirectMessages,
  createDirectMessage,
  markConversationAsRead,
} from '../services/directMessages.js';

const router = Router();
router.use(authenticate);

const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z.string().trim().min(1).optional(),
});

/**
 * GET /api/messages-prives/non-lus
 * Nombre total de messages privés non lus pour l'utilisateur connecté.
 */
router.get('/non-lus', async (req, res) => {
  const totalNonLus = await countUnreadDirectMessages(req.user.id);
  res.json({ totalNonLus });
});

/**
 * GET /api/messages-prives/conversations
 * Liste tous les autres membres de la classe avec le dernier message échangé
 * et le nombre de messages non lus pour chaque conversation.
 */
router.get('/conversations', async (req, res) => {
  const userId = req.user.id;

  const [membres, allDms] = await Promise.all([
    prisma.user.findMany({
      where: { classeId: req.user.classeId, id: { not: userId } },
      select: { id: true, nom: true, role: true },
      orderBy: { nom: 'asc' },
    }),
    prisma.message.findMany({
      where: {
        salonId: null,
        OR: [{ auteurId: userId }, { destinataireId: userId }],
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        auteurId: true,
        destinataireId: true,
        texte: true,
        luAt: true,
        createdAt: true,
      },
    }),
  ]);

  const statsByPeer = new Map();
  let totalNonLus = 0;

  for (const msg of allDms) {
    const peerId = msg.auteurId === userId ? msg.destinataireId : msg.auteurId;
    if (!peerId) continue;

    let entry = statsByPeer.get(peerId);
    if (!entry) {
      entry = { dernierMessage: msg, nonLus: 0 };
      statsByPeer.set(peerId, entry);
    }

    if (msg.destinataireId === userId && msg.luAt === null) {
      entry.nonLus += 1;
      totalNonLus += 1;
    }
  }

  const conversations = membres.map((peer) => {
    const stat = statsByPeer.get(peer.id);
    return {
      peer,
      nonLus: stat?.nonLus ?? 0,
      dernierMessage: stat?.dernierMessage
        ? {
            id: stat.dernierMessage.id,
            texte: stat.dernierMessage.texte,
            estMoi: stat.dernierMessage.auteurId === userId,
            luAt: stat.dernierMessage.luAt,
            createdAt: stat.dernierMessage.createdAt,
          }
        : null,
    };
  });

  // Conversations actives en tête (triées par dernier message décroissant), puis membres par nom
  conversations.sort((a, b) => {
    if (a.dernierMessage && b.dernierMessage) {
      return new Date(b.dernierMessage.createdAt) - new Date(a.dernierMessage.createdAt);
    }
    if (a.dernierMessage) return -1;
    if (b.dernierMessage) return 1;
    return a.peer.nom.localeCompare(b.peer.nom, 'fr');
  });

  res.json({ conversations, totalNonLus });
});

/**
 * GET /api/messages-prives/avec/:peerId
 * Historique paginé des messages privés entre l'utilisateur connecté et :peerId uniquement.
 */
router.get('/avec/:peerId', async (req, res) => {
  const peer = await assertPeerInSameClass(req.params.peerId, req.user);
  const { limit, cursor } = listQuerySchema.parse(req.query);
  const userId = req.user.id;

  const conversationFilter = {
    salonId: null,
    OR: [
      { auteurId: userId, destinataireId: peer.id },
      { auteurId: peer.id, destinataireId: userId },
    ],
  };

  let cursorFilter = {};
  if (cursor) {
    const cursorMsg = await prisma.message.findUnique({
      where: { id: cursor },
      select: { id: true, salonId: true, auteurId: true, destinataireId: true, createdAt: true },
    });
    const validCursor =
      cursorMsg &&
      cursorMsg.salonId === null &&
      ((cursorMsg.auteurId === userId && cursorMsg.destinataireId === peer.id) ||
        (cursorMsg.auteurId === peer.id && cursorMsg.destinataireId === userId));

    if (!validCursor) {
      throw AppError.badRequest('Curseur de pagination invalide.');
    }

    cursorFilter = {
      OR: [
        { createdAt: { lt: cursorMsg.createdAt } },
        { createdAt: cursorMsg.createdAt, id: { lt: cursorMsg.id } },
      ],
    };
  }

  const rows = await prisma.message.findMany({
    where: {
      AND: [conversationFilter, cursorFilter],
    },
    include: MESSAGE_INCLUDE,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? page[page.length - 1].id : null;
  page.reverse();

  res.json({
    peer: { id: peer.id, nom: peer.nom, role: peer.role },
    messages: page.map((m) => serializeMessage(m, req.user)),
    hasMore,
    nextCursor,
  });
});

/**
 * POST /api/messages-prives/avec/:peerId
 * Envoie un message privé à :peerId et le diffuse en temps réel.
 */
router.post('/avec/:peerId', async (req, res) => {
  const created = await createDirectMessage({
    destinataireId: req.params.peerId,
    user: req.user,
    input: req.body,
    io: req.app.locals.io,
  });

  res.status(201).json({ message: serializeMessage(created, req.user) });
});

/**
 * POST /api/messages-prives/avec/:peerId/lu
 * Marque tous les messages reçus de :peerId comme lus.
 */
router.post('/avec/:peerId/lu', async (req, res) => {
  const result = await markConversationAsRead({
    peerId: req.params.peerId,
    user: req.user,
    io: req.app.locals.io,
  });
  res.json(result);
});

/**
 * GET /api/messages-prives/message/:messageId
 * Récupère un message privé précis — strictement réservé aux deux participants.
 */
router.get('/message/:messageId', async (req, res) => {
  const msg = await prisma.message.findUnique({
    where: { id: req.params.messageId },
    include: MESSAGE_INCLUDE,
  });

  if (!msg || msg.salonId !== null) {
    throw AppError.notFound('Message privé introuvable.');
  }

  const isParticipant = msg.auteurId === req.user.id || msg.destinataireId === req.user.id;
  if (!isParticipant) {
    throw AppError.forbidden("Vous n'avez pas accès aux messages privés d'un autre utilisateur.");
  }

  res.json({ message: serializeMessage(msg, req.user) });
});

/**
 * DELETE /api/messages-prives/message/:messageId
 * Supprime un message privé (autorisé à son auteur, ou à l'administrateur de la classe).
 */
router.delete('/message/:messageId', async (req, res) => {
  const msg = await prisma.message.findUnique({
    where: { id: req.params.messageId },
    include: {
      auteur: { select: { classeId: true } },
      fichiers: { select: { id: true, chemin: true } },
    },
  });

  if (!msg || msg.salonId !== null) {
    throw AppError.notFound('Message privé introuvable.');
  }

  const isAuthor = msg.auteurId === req.user.id;
  const isClassAdmin = req.user.role === ROLES.ADMIN && msg.auteur.classeId === req.user.classeId;

  if (!isAuthor && !isClassAdmin) {
    throw AppError.forbidden('Vous ne pouvez supprimer que vos propres messages privés.');
  }

  await prisma.$transaction(async (tx) => {
    if (msg.fichiers.length > 0) {
      await tx.fichier.deleteMany({
        where: { id: { in: msg.fichiers.map((f) => f.id) } },
      });
    }
    await tx.message.delete({ where: { id: msg.id } });
  });

  if (msg.fichiers.length > 0) {
    await Promise.all(msg.fichiers.map((f) => storage.delete(f.chemin).catch(() => {})));
  }

  const io = req.app.locals.io;
  if (io) {
    const payload = { id: msg.id, auteurId: msg.auteurId, destinataireId: msg.destinataireId };
    io.to(`user:${msg.auteurId}`).emit('dm:deleted', payload);
    if (msg.destinataireId) {
      io.to(`user:${msg.destinataireId}`).emit('dm:deleted', payload);
      const totalNonLus = await countUnreadDirectMessages(msg.destinataireId);
      io.to(`user:${msg.destinataireId}`).emit('dm:unread', { totalNonLus });
    }
  }

  res.json({ message: 'Message privé supprimé.' });
});

export default router;
