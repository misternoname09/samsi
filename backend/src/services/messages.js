import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { ROLES } from '../db/constants.js';
import { AppError } from '../utils/AppError.js';
import { serializeMessage } from '../utils/serializers.js';

export const createSalonMessageSchema = z.object({
  texte: z
    .string({ error: 'Le message ne peut pas être vide.' })
    .trim()
    .min(1, 'Le message ne peut pas être vide.')
    .max(4000, 'Le message ne peut pas dépasser 4 000 caractères.'),
  parentId: z.string().trim().min(1).optional().nullable(),
  anonyme: z.boolean().optional().default(false),
});

export const MESSAGE_INCLUDE = {
  auteur: { select: { id: true, nom: true, role: true } },
  parent: {
    select: {
      id: true,
      texte: true,
      anonyme: true,
      auteur: { select: { id: true, nom: true, role: true } },
    },
  },
  fichiers: {
    select: { id: true, nom: true, taille: true, type: true, createdAt: true },
  },
  flammeViews: {
    select: { userId: true, viewedAt: true },
  },
  reactions: {
    include: { user: { select: { id: true, nom: true } } },
    orderBy: { createdAt: 'asc' },
  },
};

/**
 * Vérifie que le salon existe et appartient à la classe de l'utilisateur.
 */
export async function assertSalonAccess(salonId, user) {
  const salon = await prisma.salon.findUnique({ where: { id: salonId } });
  if (!salon) {
    throw AppError.notFound('Salon introuvable.');
  }
  if (salon.classeId !== user.classeId) {
    throw AppError.forbidden("Vous n'avez pas accès à ce salon.");
  }
  return salon;
}

/**
 * Diffuse un message de salon sur Socket.IO sans jamais fuiter l'auteur réel
 * d'un message anonyme vers les clients étudiants ou délégués.
 */
export function emitSalonMessage(io, message) {
  if (!io || !message.salonId) return;

  const salonRoom = `salon:${message.salonId}`;
  const adminRoom = `${salonRoom}:admin`;
  const membersRoom = `${salonRoom}:members`;

  if (!message.anonyme) {
    // Message nominatif : vue identique pour tous (l'auteur calcule estMoi côté client ou reçoit déjà sa réponse)
    const payload = serializeMessage(message, { role: ROLES.ETUDIANT, id: null });
    io.to(salonRoom).emit('message:new', payload);
    return;
  }

  // Message anonyme :
  // 1) Les administrateurs dans le salon reçoivent l'identité réelle
  const adminPayload = serializeMessage(message, { role: ROLES.ADMIN, id: null });
  io.to(adminRoom).emit('message:new', adminPayload);

  // 2) Les autres membres (étudiants + délégués) reçoivent la version strictement masquée
  const publicAnonPayload = serializeMessage(message, { role: ROLES.ETUDIANT, id: null });
  io.to(membersRoom).except(`user:${message.auteurId}`).emit('message:new', publicAnonPayload);

  // 3) Si l'auteur n'est pas admin, il reçoit sa propre copie avec `estMoi: true`
  //    (uniquement s'il est dans la room members, évite le doublon pour un auteur admin)
  if (message.auteur?.role !== ROLES.ADMIN) {
    const selfAnonPayload = serializeMessage(message, { role: ROLES.ETUDIANT, id: message.auteurId });
    io.to(`user:${message.auteurId}`).emit('message:new', selfAnonPayload);
  }
}

/**
 * Crée un message dans un salon (utilisé par REST et par Socket.IO).
 */
export async function createSalonMessage({ salonId, user, input, io }) {
  await assertSalonAccess(salonId, user);
  const data = createSalonMessageSchema.parse(input);

  if (data.parentId) {
    const parent = await prisma.message.findUnique({
      where: { id: data.parentId },
      select: { id: true, salonId: true },
    });
    if (!parent || parent.salonId !== salonId) {
      throw AppError.badRequest('Le message auquel vous répondez est introuvable dans ce salon.');
    }
  }

  const created = await prisma.message.create({
    data: {
      auteurId: user.id,
      salonId,
      texte: data.texte,
      parentId: data.parentId ?? null,
      anonyme: data.anonyme,
    },
    include: MESSAGE_INCLUDE,
  });

  emitSalonMessage(io, created);
  return created;
}
