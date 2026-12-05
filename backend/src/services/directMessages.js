import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { AppError } from '../utils/AppError.js';
import { serializeMessage } from '../utils/serializers.js';
import { MESSAGE_INCLUDE } from './messages.js';

export const createDirectMessageSchema = z.object({
  texte: z
    .string({ error: 'Le message ne peut pas être vide.' })
    .trim()
    .min(1, 'Le message ne peut pas être vide.')
    .max(4000, 'Le message ne peut pas dépasser 4 000 caractères.'),
  parentId: z.string().trim().min(1).optional().nullable(),
});

/**
 * Vérifie que le correspondant existe, appartient à la même classe que l'utilisateur
 * et n'est pas l'utilisateur lui-même.
 */
export async function assertPeerInSameClass(peerId, user) {
  if (peerId === user.id) {
    throw AppError.badRequest('Vous ne pouvez pas démarrer une conversation privée avec vous-même.');
  }

  const peer = await prisma.user.findUnique({
    where: { id: peerId },
    select: { id: true, nom: true, role: true, classeId: true },
  });

  if (!peer) {
    throw AppError.notFound('Utilisateur introuvable.');
  }

  if (peer.classeId !== user.classeId) {
    throw AppError.forbidden("Vous ne pouvez communiquer qu'avec les membres de votre classe.");
  }

  return peer;
}

/**
 * Calcule le nombre total de messages privés non lus pour un utilisateur.
 */
export async function countUnreadDirectMessages(userId) {
  return prisma.message.count({
    where: {
      salonId: null,
      destinataireId: userId,
      luAt: null,
    },
  });
}

/**
 * Crée un message privé entre `user` et `destinataireId`, et le diffuse en temps réel
 * exclusivement aux deux participants.
 */
export async function createDirectMessage({ destinataireId, user, input, io }) {
  await assertPeerInSameClass(destinataireId, user);
  const data = createDirectMessageSchema.parse(input);

  if (data.parentId) {
    const parent = await prisma.message.findUnique({
      where: { id: data.parentId },
      select: { id: true, salonId: true, auteurId: true, destinataireId: true },
    });
    const inConversation =
      parent &&
      parent.salonId === null &&
      ((parent.auteurId === user.id && parent.destinataireId === destinataireId) ||
        (parent.auteurId === destinataireId && parent.destinataireId === user.id));

    if (!inConversation) {
      throw AppError.badRequest('Le message auquel vous répondez ne fait pas partie de cette conversation.');
    }
  }

  const created = await prisma.message.create({
    data: {
      auteurId: user.id,
      destinataireId,
      salonId: null,
      texte: data.texte,
      parentId: data.parentId ?? null,
      anonyme: false,
      luAt: null,
    },
    include: MESSAGE_INCLUDE,
  });

  if (io) {
    const forRecipient = serializeMessage(created, { id: destinataireId, role: 'ETUDIANT' });
    const forSender = serializeMessage(created, user);

    io.to(`user:${destinataireId}`).emit('dm:new', forRecipient);
    io.to(`user:${user.id}`).emit('dm:new', forSender);

    const totalNonLus = await countUnreadDirectMessages(destinataireId);
    io.to(`user:${destinataireId}`).emit('dm:unread', { totalNonLus });
  }

  return created;
}

/**
 * Marque comme lus tous les messages envoyés par `peerId` à `user.id`
 * et notifie l'expéditeur ainsi que les autres onglets de l'utilisateur.
 */
export async function markConversationAsRead({ peerId, user, io }) {
  await assertPeerInSameClass(peerId, user);

  const now = new Date();
  const updated = await prisma.message.updateMany({
    where: {
      salonId: null,
      auteurId: peerId,
      destinataireId: user.id,
      luAt: null,
    },
    data: { luAt: now },
  });

  const totalNonLus = await countUnreadDirectMessages(user.id);

  if (io && updated.count > 0) {
    io.to(`user:${peerId}`).emit('dm:read', {
      parUserId: user.id,
      luAt: now.toISOString(),
    });
    io.to(`user:${user.id}`).emit('dm:unread', { totalNonLus });
  }

  return { count: updated.count, luAt: now, totalNonLus };
}
