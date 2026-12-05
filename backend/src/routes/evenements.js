import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { ROLES } from '../db/constants.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { AppError } from '../utils/AppError.js';

const router = Router();
router.use(authenticate);

const EVENEMENT_INCLUDE = {
  createur: { select: { id: true, nom: true, role: true } },
};

const dateSchema = z
  .string({ error: 'La date est requise.' })
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), { message: 'Date invalide.' })
  .transform((val) => new Date(val));

const createEvenementSchema = z.object({
  titre: z
    .string({ error: 'Le titre est requis.' })
    .trim()
    .min(3, 'Le titre doit contenir au moins 3 caractères.')
    .max(120, 'Le titre ne peut pas dépasser 120 caractères.'),
  date: dateSchema,
  description: z
    .string()
    .trim()
    .max(2000, 'La description ne peut pas dépasser 2 000 caractères.')
    .optional()
    .default(''),
});

const updateEvenementSchema = z
  .object({
    titre: z.string().trim().min(3).max(120).optional(),
    date: dateSchema.optional(),
    description: z.string().trim().max(2000).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, { message: 'Aucune modification fournie.' });

function serializeEvenement(ev) {
  const diffMs = ev.date.getTime() - Date.now();
  const estPasse = diffMs < 0;
  // Rappel affiché la veille (échéance dans les 48 prochaines heures)
  const rappelVeille = !estPasse && diffMs <= 48 * 60 * 60 * 1000;

  return {
    id: ev.id,
    titre: ev.titre,
    date: ev.date,
    description: ev.description,
    classeId: ev.classeId,
    createurId: ev.createurId,
    createur: ev.createur
      ? { id: ev.createur.id, nom: ev.createur.nom, role: ev.createur.role }
      : null,
    estPasse,
    rappelVeille,
    createdAt: ev.createdAt,
  };
}

/**
 * GET /api/evenements?prochains=3
 * Liste les échéances de la classe, triées par date croissante.
 * Si `prochains=N` est fourni, ne renvoie que les N prochaines échéances à venir.
 */
router.get('/', async (req, res) => {
  const prochainsRaw = req.query.prochains;
  const prochains = prochainsRaw !== undefined ? Number.parseInt(String(prochainsRaw), 10) : null;

  if (prochainsRaw !== undefined && (!Number.isInteger(prochains) || prochains < 1 || prochains > 50)) {
    throw AppError.badRequest('Le paramètre prochains doit être un entier entre 1 et 50.');
  }

  const evenements = await prisma.evenement.findMany({
    where: {
      classeId: req.user.classeId,
      ...(prochains ? { date: { gte: new Date() } } : {}),
    },
    include: EVENEMENT_INCLUDE,
    orderBy: { date: 'asc' },
    ...(prochains ? { take: prochains } : {}),
  });

  res.json({
    evenements: evenements.map(serializeEvenement),
  });
});

/**
 * POST /api/evenements
 * Ajoute une échéance à l'agenda de la classe (réservé aux délégués et à l'administrateur).
 */
router.post('/', requireRole(ROLES.DELEGUE, ROLES.ADMIN), async (req, res) => {
  const data = createEvenementSchema.parse(req.body);

  const created = await prisma.evenement.create({
    data: {
      titre: data.titre,
      date: data.date,
      description: data.description,
      classeId: req.user.classeId,
      createurId: req.user.id,
    },
    include: EVENEMENT_INCLUDE,
  });

  const dto = serializeEvenement(created);
  req.app.locals.io?.to(`classe:${req.user.classeId}`).emit('evenement:created', dto);
  res.status(201).json({ evenement: dto });
});

/**
 * PATCH /api/evenements/:evenementId
 * Met à jour une échéance (réservé aux délégués et à l'administrateur).
 */
router.patch('/:evenementId', requireRole(ROLES.DELEGUE, ROLES.ADMIN), async (req, res) => {
  const existing = await prisma.evenement.findUnique({ where: { id: req.params.evenementId } });
  if (!existing) throw AppError.notFound('Échéance introuvable.');
  if (existing.classeId !== req.user.classeId) {
    throw AppError.forbidden("Vous n'avez pas accès à cette échéance.");
  }

  const data = updateEvenementSchema.parse(req.body);
  const updated = await prisma.evenement.update({
    where: { id: existing.id },
    data,
    include: EVENEMENT_INCLUDE,
  });

  const dto = serializeEvenement(updated);
  req.app.locals.io?.to(`classe:${req.user.classeId}`).emit('evenement:updated', dto);
  res.json({ evenement: dto });
});

/**
 * DELETE /api/evenements/:evenementId
 * Supprime une échéance (réservé aux délégués et à l'administrateur).
 */
router.delete('/:evenementId', requireRole(ROLES.DELEGUE, ROLES.ADMIN), async (req, res) => {
  const existing = await prisma.evenement.findUnique({ where: { id: req.params.evenementId } });
  if (!existing) throw AppError.notFound('Échéance introuvable.');
  if (existing.classeId !== req.user.classeId) {
    throw AppError.forbidden("Vous n'avez pas accès à cette échéance.");
  }

  await prisma.evenement.delete({ where: { id: existing.id } });
  req.app.locals.io?.to(`classe:${req.user.classeId}`).emit('evenement:deleted', { id: existing.id });
  res.json({ message: 'Échéance supprimée.' });
});

export default router;
