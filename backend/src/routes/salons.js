import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { ROLES, SALON_TYPES } from '../db/constants.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { AppError } from '../utils/AppError.js';
import { serializeMessage } from '../utils/serializers.js';
import { assertSalonAccess, createSalonMessage, MESSAGE_INCLUDE } from '../services/messages.js';

const router = Router();
router.use(authenticate);

const createSalonSchema = z.object({
  nom: z
    .string({ error: 'Le nom du salon est requis.' })
    .trim()
    .min(2, 'Le nom du salon doit contenir au moins 2 caractères.')
    .max(60, 'Le nom du salon ne peut pas dépasser 60 caractères.'),
  type: z
    .enum([SALON_TYPES.MATIERE, SALON_TYPES.PROJET], {
      error: 'Le type doit être MATIERE ou PROJET.',
    })
    .default(SALON_TYPES.MATIERE),
});

const listMessagesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z.string().trim().min(1).optional(),
});

/**
 * GET /api/salons
 * Liste les salons de la classe de l'utilisateur (« Général » toujours en premier).
 */
router.get('/', async (req, res) => {
  const salons = await prisma.salon.findMany({
    where: { classeId: req.user.classeId },
    include: {
      _count: { select: { messages: true, fichiers: true } },
    },
    orderBy: [{ createdAt: 'asc' }],
  });

  // Garantit que le salon GENERAL apparaît toujours en tête
  salons.sort((a, b) => {
    if (a.type === SALON_TYPES.GENERAL && b.type !== SALON_TYPES.GENERAL) return -1;
    if (b.type === SALON_TYPES.GENERAL && a.type !== SALON_TYPES.GENERAL) return 1;
    return new Date(a.createdAt) - new Date(b.createdAt);
  });

  res.json({
    salons: salons.map((s) => ({
      id: s.id,
      nom: s.nom,
      type: s.type,
      classeId: s.classeId,
      createdAt: s.createdAt,
      nbMessages: s._count.messages,
      nbFichiers: s._count.fichiers,
    })),
  });
});

/**
 * POST /api/salons
 * Crée un nouveau salon (réservé aux délégués et à l'administrateur).
 */
router.post('/', requireRole(ROLES.DELEGUE, ROLES.ADMIN), async (req, res) => {
  const data = createSalonSchema.parse(req.body);

  const existing = await prisma.salon.findUnique({
    where: { classeId_nom: { classeId: req.user.classeId, nom: data.nom } },
    select: { id: true },
  });
  if (existing) {
    throw AppError.conflict('Un salon portant ce nom existe déjà dans votre classe.');
  }

  let salon;
  try {
    salon = await prisma.salon.create({
      data: {
        nom: data.nom,
        type: data.type,
        classeId: req.user.classeId,
      },
    });
  } catch (err) {
    if (err?.code === 'P2002') {
      throw AppError.conflict('Un salon portant ce nom existe déjà dans votre classe.');
    }
    throw err;
  }

  const dto = {
    id: salon.id,
    nom: salon.nom,
    type: salon.type,
    classeId: salon.classeId,
    createdAt: salon.createdAt,
    nbMessages: 0,
    nbFichiers: 0,
  };

  req.app.locals.io?.to(`classe:${req.user.classeId}`).emit('salon:created', dto);
  res.status(201).json({ salon: dto });
});

/**
 * DELETE /api/salons/:salonId
 * Supprime un salon (réservé à l'administrateur ; le salon Général ne peut pas être supprimé).
 */
router.delete('/:salonId', requireRole(ROLES.ADMIN), async (req, res) => {
  const salon = await assertSalonAccess(req.params.salonId, req.user);
  if (salon.type === SALON_TYPES.GENERAL) {
    throw AppError.badRequest('Le salon Général ne peut pas être supprimé.');
  }

  await prisma.salon.delete({ where: { id: salon.id } });
  req.app.locals.io?.to(`classe:${req.user.classeId}`).emit('salon:deleted', { id: salon.id });
  res.json({ message: 'Salon supprimé.' });
});

/**
 * GET /api/salons/:salonId/messages
 * Historique paginé par curseur (les plus récents d'abord côté DB, retournés en ordre chronologique).
 */
router.get('/:salonId/messages', async (req, res) => {
  const salon = await assertSalonAccess(req.params.salonId, req.user);
  const { limit, cursor } = listMessagesQuerySchema.parse(req.query);

  let cursorFilter = {};
  if (cursor) {
    const cursorMsg = await prisma.message.findUnique({
      where: { id: cursor },
      select: { id: true, salonId: true, createdAt: true },
    });
    if (!cursorMsg || cursorMsg.salonId !== salon.id) {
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
      salonId: salon.id,
      ...cursorFilter,
    },
    include: MESSAGE_INCLUDE,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? page[page.length - 1].id : null;

  // Retourne en ordre chronologique (ancien -> récent) pour affichage naturel
  page.reverse();

  res.json({
    messages: page.map((m) => serializeMessage(m, req.user)),
    hasMore,
    nextCursor,
  });
});

/**
 * POST /api/salons/:salonId/messages
 * Envoie un message dans un salon (normal ou anonyme, avec réponse optionnelle) et diffuse en temps réel.
 */
router.post('/:salonId/messages', async (req, res) => {
  const created = await createSalonMessage({
    salonId: req.params.salonId,
    user: req.user,
    input: req.body,
    io: req.app.locals.io,
  });

  res.status(201).json({ message: serializeMessage(created, req.user) });
});

/**
 * DELETE /api/salons/:salonId/messages/:messageId
 * Supprime un message (autorisé à son auteur ou à l'administrateur).
 */
router.delete('/:salonId/messages/:messageId', async (req, res) => {
  const salon = await assertSalonAccess(req.params.salonId, req.user);

  const msg = await prisma.message.findUnique({
    where: { id: req.params.messageId },
    select: { id: true, salonId: true, auteurId: true },
  });

  if (!msg || msg.salonId !== salon.id) {
    throw AppError.notFound('Message introuvable dans ce salon.');
  }

  const canDelete = msg.auteurId === req.user.id || req.user.role === ROLES.ADMIN;
  if (!canDelete) {
    throw AppError.forbidden('Vous ne pouvez supprimer que vos propres messages.');
  }

  await prisma.message.delete({ where: { id: msg.id } });
  req.app.locals.io?.to(`salon:${salon.id}`).emit('message:deleted', {
    id: msg.id,
    salonId: salon.id,
  });

  res.json({ message: 'Message supprimé.' });
});

export default router;
