import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { ALLOWED_REACTION_EMOJIS } from '../db/constants.js';
import { authenticate } from '../middleware/auth.js';
import { AppError } from '../utils/AppError.js';
import { serializeReactions } from '../utils/serializers.js';

const router = Router();
router.use(authenticate);

const toggleReactionSchema = z.object({
  emoji: z.enum(ALLOWED_REACTION_EMOJIS, {
    error: 'Réaction emoji non autorisée.',
  }),
});

/**
 * POST /api/reactions/:messageId
 * Ajoute ou retire une réaction emoji sur un message de salon ou un message privé.
 * Synchronise immédiatement tous les participants via Socket.IO.
 */
router.post('/:messageId', async (req, res) => {
  const { emoji } = toggleReactionSchema.parse(req.body);
  const messageId = req.params.messageId;

  const message = await prisma.message.findUnique({
    where: { id: messageId },
    include: { salon: { select: { id: true, classeId: true } } },
  });

  if (!message) {
    throw AppError.notFound('Message introuvable.');
  }

  // Contrôle d'accès strict (salon de la classe OU participant du MP)
  if (message.salonId) {
    if (message.salon?.classeId !== req.user.classeId) {
      throw AppError.forbidden("Vous n'avez pas accès à ce salon.");
    }
  } else {
    const isParticipant = message.auteurId === req.user.id || message.destinataireId === req.user.id;
    if (!isParticipant) {
      throw AppError.forbidden("Vous n'avez pas accès à cette conversation privée.");
    }
  }

  const key = { messageId_userId_emoji: { messageId, userId: req.user.id, emoji } };
  const existing = await prisma.reaction.findUnique({ where: key });

  let toggled;
  if (existing) {
    await prisma.reaction.delete({ where: key });
    toggled = 'removed';
  } else {
    await prisma.reaction.create({
      data: { messageId, userId: req.user.id, emoji },
    });
    toggled = 'added';
  }

  const allReactions = await prisma.reaction.findMany({
    where: { messageId },
    include: { user: { select: { id: true, nom: true } } },
    orderBy: { createdAt: 'asc' },
  });

  const broadcastReactions = serializeReactions(allReactions, null);
  const viewerReactions = serializeReactions(allReactions, req.user);

  const io = req.app.locals.io;
  if (io) {
    const payload = {
      messageId,
      salonId: message.salonId,
      auteurId: message.auteurId,
      destinataireId: message.destinataireId,
      reactions: broadcastReactions,
    };
    if (message.salonId) {
      io.to(`salon:${message.salonId}`).emit('message:reactions', payload);
    } else {
      io.to(`user:${message.auteurId}`).emit('message:reactions', payload);
      if (message.destinataireId) {
        io.to(`user:${message.destinataireId}`).emit('message:reactions', payload);
      }
    }
  }

  res.json({ messageId, toggled, reactions: viewerReactions });
});

export default router;
