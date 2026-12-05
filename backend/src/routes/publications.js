import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { ROLES } from '../db/constants.js';
import { authenticate } from '../middleware/auth.js';
import { AppError } from '../utils/AppError.js';
import { serializePost } from '../utils/serializers.js';

const router = Router();
router.use(authenticate);

const PUBLICATION_INCLUDE = {
  auteur: { select: { id: true, nom: true, role: true } },
};

const createPublicationSchema = z.object({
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
  anonyme: z.boolean().optional().default(false),
});

function emitPublication(io, classeId, eventName, pub) {
  if (!io) return;
  if (!pub.anonyme) {
    io.to(`classe:${classeId}`).emit(eventName, serializePost(pub, { role: ROLES.ETUDIANT, id: null }));
    return;
  }
  io.to(`classe:${classeId}:admin`).emit(eventName, serializePost(pub, { role: ROLES.ADMIN, id: null }));
  io.to(`classe:${classeId}:members`)
    .except(`user:${pub.auteurId}`)
    .emit(eventName, serializePost(pub, { role: ROLES.ETUDIANT, id: null }));
  if (pub.auteur?.role !== ROLES.ADMIN) {
    io.to(`user:${pub.auteurId}`).emit(eventName, serializePost(pub, { role: ROLES.ETUDIANT, id: pub.auteurId }));
  }
}

/**
 * GET /api/publications
 * Liste les publications du mur de la classe (ouvert à tous, anonymat respecté).
 */
router.get('/', async (req, res) => {
  const publications = await prisma.publication.findMany({
    where: { classeId: req.user.classeId },
    include: PUBLICATION_INCLUDE,
    orderBy: { createdAt: 'desc' },
  });

  res.json({
    publications: publications.map((p) => serializePost(p, req.user)),
  });
});

/**
 * POST /api/publications
 * Permet à tout membre de la classe de publier (normalement ou anonymement).
 * L'auteur réel reste visible uniquement par l'administrateur.
 */
router.post('/', async (req, res) => {
  const data = createPublicationSchema.parse(req.body);

  const created = await prisma.publication.create({
    data: {
      titre: data.titre,
      texte: data.texte,
      anonyme: data.anonyme,
      auteurId: req.user.id,
      classeId: req.user.classeId,
    },
    include: PUBLICATION_INCLUDE,
  });

  emitPublication(req.app.locals.io, req.user.classeId, 'publication:created', created);
  res.status(201).json({ publication: serializePost(created, req.user) });
});

/**
 * DELETE /api/publications/:publicationId
 * Supprime une publication (autorisé à son auteur — même anonyme — ou à l'administrateur).
 */
router.delete('/:publicationId', async (req, res) => {
  const existing = await prisma.publication.findUnique({ where: { id: req.params.publicationId } });
  if (!existing) throw AppError.notFound('Publication introuvable.');
  if (existing.classeId !== req.user.classeId) {
    throw AppError.forbidden("Vous n'avez pas accès à cette publication.");
  }

  const canDelete = existing.auteurId === req.user.id || req.user.role === ROLES.ADMIN;
  if (!canDelete) {
    throw AppError.forbidden('Vous ne pouvez supprimer que vos propres publications.');
  }

  await prisma.publication.delete({ where: { id: existing.id } });
  req.app.locals.io?.to(`classe:${req.user.classeId}`).emit('publication:deleted', { id: existing.id });
  res.json({ message: 'Publication supprimée.' });
});

export default router;
