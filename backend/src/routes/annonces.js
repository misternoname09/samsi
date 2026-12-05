import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { ROLES } from '../db/constants.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { AppError } from '../utils/AppError.js';
import { serializePost } from '../utils/serializers.js';

const router = Router();
router.use(authenticate);

const ANNONCE_INCLUDE = {
  auteur: { select: { id: true, nom: true, role: true } },
};

const createAnnonceSchema = z.object({
  titre: z
    .string({ error: 'Le titre est requis.' })
    .trim()
    .min(3, 'Le titre doit contenir au moins 3 caractères.')
    .max(120, 'Le titre ne peut pas dépasser 120 caractères.'),
  texte: z
    .string({ error: 'Le contenu est requis.' })
    .trim()
    .min(3, 'Le contenu doit contenir au moins 3 caractères.')
    .max(4000, 'Le contenu ne peut pas dépasser 4 000 caractères.'),
  epinglee: z.boolean().optional().default(false),
  anonyme: z.boolean().optional().default(false),
});

const updateAnnonceSchema = z
  .object({
    titre: z.string().trim().min(3).max(120).optional(),
    texte: z.string().trim().min(3).max(4000).optional(),
    epinglee: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, { message: 'Aucune modification fournie.' });

function emitClassPost(io, classeId, eventName, post) {
  if (!io) return;
  if (!post.anonyme) {
    io.to(`classe:${classeId}`).emit(eventName, serializePost(post, { role: ROLES.ETUDIANT, id: null }));
    return;
  }
  io.to(`classe:${classeId}:admin`).emit(eventName, serializePost(post, { role: ROLES.ADMIN, id: null }));
  io.to(`classe:${classeId}:members`)
    .except(`user:${post.auteurId}`)
    .emit(eventName, serializePost(post, { role: ROLES.ETUDIANT, id: null }));
  if (post.auteur?.role !== ROLES.ADMIN) {
    io.to(`user:${post.auteurId}`).emit(eventName, serializePost(post, { role: ROLES.ETUDIANT, id: post.auteurId }));
  }
}

/**
 * GET /api/annonces
 * Liste les annonces de la classe (épinglées en premier, puis plus récentes).
 */
router.get('/', async (req, res) => {
  const onlyPinned = req.query.epinglees === 'true';

  const annonces = await prisma.annonce.findMany({
    where: {
      classeId: req.user.classeId,
      ...(onlyPinned ? { epinglee: true } : {}),
    },
    include: ANNONCE_INCLUDE,
    orderBy: [{ epinglee: 'desc' }, { createdAt: 'desc' }],
  });

  res.json({
    annonces: annonces.map((a) => serializePost(a, req.user)),
  });
});

/**
 * POST /api/annonces
 * Publie une annonce officielle (strictement réservé aux délégués et à l'administrateur).
 */
router.post('/', requireRole(ROLES.DELEGUE, ROLES.ADMIN), async (req, res) => {
  const data = createAnnonceSchema.parse(req.body);

  const created = await prisma.annonce.create({
    data: {
      titre: data.titre,
      texte: data.texte,
      epinglee: data.epinglee,
      anonyme: data.anonyme,
      auteurId: req.user.id,
      classeId: req.user.classeId,
    },
    include: ANNONCE_INCLUDE,
  });

  emitClassPost(req.app.locals.io, req.user.classeId, 'annonce:created', created);
  res.status(201).json({ annonce: serializePost(created, req.user) });
});

/**
 * PATCH /api/annonces/:annonceId
 * Modifie ou épingle/désépingle une annonce (réservé aux délégués et à l'administrateur).
 */
router.patch('/:annonceId', requireRole(ROLES.DELEGUE, ROLES.ADMIN), async (req, res) => {
  const existing = await prisma.annonce.findUnique({ where: { id: req.params.annonceId } });
  if (!existing) throw AppError.notFound('Annonce introuvable.');
  if (existing.classeId !== req.user.classeId) {
    throw AppError.forbidden("Vous n'avez pas accès à cette annonce.");
  }

  const data = updateAnnonceSchema.parse(req.body);
  const updated = await prisma.annonce.update({
    where: { id: existing.id },
    data,
    include: ANNONCE_INCLUDE,
  });

  emitClassPost(req.app.locals.io, req.user.classeId, 'annonce:updated', updated);
  res.json({ annonce: serializePost(updated, req.user) });
});

/**
 * DELETE /api/annonces/:annonceId
 * Supprime une annonce (réservé aux délégués et à l'administrateur de la classe).
 */
router.delete('/:annonceId', requireRole(ROLES.DELEGUE, ROLES.ADMIN), async (req, res) => {
  const existing = await prisma.annonce.findUnique({ where: { id: req.params.annonceId } });
  if (!existing) throw AppError.notFound('Annonce introuvable.');
  if (existing.classeId !== req.user.classeId) {
    throw AppError.forbidden("Vous n'avez pas accès à cette annonce.");
  }

  await prisma.annonce.delete({ where: { id: existing.id } });
  req.app.locals.io?.to(`classe:${req.user.classeId}`).emit('annonce:deleted', { id: existing.id });
  res.json({ message: 'Annonce supprimée.' });
});

export default router;
