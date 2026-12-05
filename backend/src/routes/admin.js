import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { ROLES, ROLE_VALUES } from '../db/constants.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { serializeUser } from '../utils/serializers.js';
import { AppError } from '../utils/AppError.js';
import { storage } from '../storage/index.js';

const router = Router();

router.use(authenticate, requireRole(ROLES.ADMIN));

const createUserSchema = z.object({
  nom: z
    .string({ error: 'Le nom est requis.' })
    .trim()
    .min(2, 'Le nom doit contenir au moins 2 caractères.')
    .max(80, 'Le nom ne peut pas dépasser 80 caractères.'),
  email: z
    .string({ error: "L'adresse e-mail est requise." })
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: 'Adresse e-mail invalide.' })),
  motDePasse: z
    .string({ error: 'Le mot de passe est requis.' })
    .min(8, 'Le mot de passe doit contenir au moins 8 caractères.')
    .max(128, 'Le mot de passe ne peut pas dépasser 128 caractères.')
    .regex(/[A-Za-zÀ-ÿ]/, 'Le mot de passe doit contenir au moins une lettre.')
    .regex(/[0-9]/, 'Le mot de passe doit contenir au moins un chiffre.'),
  role: z.enum(ROLE_VALUES, { error: 'Rôle invalide (ETUDIANT, DELEGUE ou ADMIN).' }).default(ROLES.ETUDIANT),
});

const updateRoleSchema = z.object({
  role: z.enum(ROLE_VALUES, { error: 'Rôle invalide (ETUDIANT, DELEGUE ou ADMIN).' }),
});

const updateClasseSchema = z
  .object({
    nom: z
      .string()
      .trim()
      .min(2, 'Le nom de la classe doit contenir au moins 2 caractères.')
      .max(100, 'Le nom de la classe ne peut pas dépasser 100 caractères.')
      .optional(),
    codeInvitation: z
      .string()
      .trim()
      .min(4, "Le code d'invitation doit contenir au moins 4 caractères.")
      .max(40, "Le code d'invitation ne peut pas dépasser 40 caractères.")
      .regex(/^[A-Za-z0-9-]+$/, "Le code d'invitation ne peut contenir que des lettres, chiffres et tirets.")
      .optional(),
    regenererCode: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, { message: 'Aucune modification fournie.' });

function generateInviteCode() {
  return `SAMSI-${randomBytes(3).toString('hex').toUpperCase()}`;
}

/**
 * GET /api/admin/users
 * Liste tous les comptes de la classe de l'administrateur.
 */
router.get('/users', async (req, res) => {
  const users = await prisma.user.findMany({
    where: { classeId: req.user.classeId },
    include: {
      classe: true,
      _count: { select: { messagesEnvoyes: true, fichiers: true, publications: true } },
    },
    orderBy: { createdAt: 'asc' },
  });

  res.json({
    users: users.map((u) => ({
      ...serializeUser(u),
      stats: u._count,
    })),
  });
});

/**
 * POST /api/admin/users
 * Crée directement un compte utilisateur dans la classe de l'administrateur.
 */
router.post('/users', async (req, res) => {
  const data = createUserSchema.parse(req.body);

  const existing = await prisma.user.findUnique({
    where: { email: data.email },
    select: { id: true },
  });
  if (existing) {
    throw AppError.conflict('Un compte existe déjà avec cette adresse e-mail.');
  }

  const motDePasseHash = await bcrypt.hash(data.motDePasse, 10);

  let created;
  try {
    created = await prisma.user.create({
      data: {
        nom: data.nom,
        email: data.email,
        motDePasseHash,
        role: data.role,
        classeId: req.user.classeId,
      },
      include: { classe: true },
    });
  } catch (err) {
    if (err?.code === 'P2002') {
      throw AppError.conflict('Un compte existe déjà avec cette adresse e-mail.');
    }
    throw err;
  }

  res.status(201).json({ user: serializeUser(created) });
});

/**
 * PATCH /api/admin/users/:userId/role
 * Modifie le rôle d'un membre de la classe (empêche de retirer le dernier ADMIN).
 */
router.patch('/users/:userId/role', async (req, res) => {
  const { role } = updateRoleSchema.parse(req.body);

  const target = await prisma.user.findUnique({
    where: { id: req.params.userId },
    include: { classe: true },
  });
  if (!target) throw AppError.notFound('Utilisateur introuvable.');
  if (target.classeId !== req.user.classeId) {
    throw AppError.forbidden("Cet utilisateur n'appartient pas à votre classe.");
  }

  if (target.role === ROLES.ADMIN && role !== ROLES.ADMIN) {
    const adminCount = await prisma.user.count({
      where: { classeId: req.user.classeId, role: ROLES.ADMIN },
    });
    if (adminCount <= 1) {
      throw AppError.badRequest(
        'Impossible de rétrograder le dernier administrateur de la classe. Nommez d’abord un autre administrateur.',
      );
    }
  }

  const updated = await prisma.user.update({
    where: { id: target.id },
    data: { role },
    include: { classe: true },
  });

  res.json({ user: serializeUser(updated) });
});

/**
 * DELETE /api/admin/users/:userId
 * Supprime un compte membre de la classe ainsi que ses fichiers stockés et contenus.
 */
router.delete('/users/:userId', async (req, res) => {
  const target = await prisma.user.findUnique({
    where: { id: req.params.userId },
    include: { fichiers: { select: { chemin: true } } },
  });
  if (!target) throw AppError.notFound('Utilisateur introuvable.');
  if (target.classeId !== req.user.classeId) {
    throw AppError.forbidden("Cet utilisateur n'appartient pas à votre classe.");
  }
  if (target.id === req.user.id) {
    throw AppError.badRequest(
      'Pour supprimer votre propre compte, utilisez la page « Mon compte ».',
    );
  }

  if (target.role === ROLES.ADMIN) {
    const adminCount = await prisma.user.count({
      where: { classeId: req.user.classeId, role: ROLES.ADMIN },
    });
    if (adminCount <= 1) {
      throw AppError.badRequest('Impossible de supprimer le dernier administrateur de la classe.');
    }
  }

  await prisma.user.delete({ where: { id: target.id } });
  await Promise.all(target.fichiers.map((f) => storage.delete(f.chemin).catch(() => {})));

  res.json({ message: `Le compte de ${target.nom} et ses contenus ont été supprimés.` });
});

/**
 * PATCH /api/admin/classe
 * Modifie le nom de la classe ou son code d'invitation.
 */
router.patch('/classe', async (req, res) => {
  const data = updateClasseSchema.parse(req.body);
  const updateData = {};

  if (data.nom) updateData.nom = data.nom;
  if (data.regenererCode) {
    updateData.codeInvitation = generateInviteCode();
  } else if (data.codeInvitation) {
    updateData.codeInvitation = data.codeInvitation.toUpperCase();
  }

  let updated;
  try {
    updated = await prisma.classe.update({
      where: { id: req.user.classeId },
      data: updateData,
    });
  } catch (err) {
    if (err?.code === 'P2002') {
      throw AppError.conflict("Ce code d'invitation est déjà utilisé par une autre classe.");
    }
    throw err;
  }

  res.json({
    classe: {
      id: updated.id,
      nom: updated.nom,
      codeInvitation: updated.codeInvitation,
    },
  });
});

/**
 * GET /api/admin/supervision
 * Vue globale de modération réservée à l'administrateur de la classe :
 * - statistiques globales ;
 * - tous les contenus anonymes (messages, publications, annonces) avec identité réelle ;
 * - derniers messages de salons et derniers échanges privés de la classe.
 */
router.get('/supervision', async (req, res) => {
  const classeId = req.user.classeId;

  const [
    nbMembres,
    nbSalons,
    nbMessagesSalon,
    nbMessagesPrives,
    nbFichiers,
    nbAnnonces,
    nbPublications,
    nbEvenements,
    messagesAnonymes,
    publicationsAnonymes,
    annoncesAnonymes,
    messagesSalonsRecents,
    messagesPrivesRecents,
  ] = await Promise.all([
    prisma.user.count({ where: { classeId } }),
    prisma.salon.count({ where: { classeId } }),
    prisma.message.count({ where: { salon: { classeId } } }),
    prisma.message.count({ where: { salonId: null, auteur: { classeId } } }),
    prisma.fichier.count({ where: { salon: { classeId } } }),
    prisma.annonce.count({ where: { classeId } }),
    prisma.publication.count({ where: { classeId } }),
    prisma.evenement.count({ where: { classeId } }),
    prisma.message.findMany({
      where: { salon: { classeId }, anonyme: true },
      include: {
        auteur: { select: { id: true, nom: true, email: true, role: true } },
        salon: { select: { id: true, nom: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    prisma.publication.findMany({
      where: { classeId, anonyme: true },
      include: {
        auteur: { select: { id: true, nom: true, email: true, role: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    prisma.annonce.findMany({
      where: { classeId, anonyme: true },
      include: {
        auteur: { select: { id: true, nom: true, email: true, role: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    prisma.message.findMany({
      where: { salon: { classeId } },
      include: {
        auteur: { select: { id: true, nom: true, email: true, role: true } },
        salon: { select: { id: true, nom: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 60,
    }),
    prisma.message.findMany({
      where: { salonId: null, auteur: { classeId } },
      include: {
        auteur: { select: { id: true, nom: true, email: true, role: true } },
        destinataire: { select: { id: true, nom: true, email: true, role: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 60,
    }),
  ]);

  res.json({
    stats: {
      membres: nbMembres,
      salons: nbSalons,
      messagesSalon: nbMessagesSalon,
      messagesPrives: nbMessagesPrives,
      contenusAnonymes: messagesAnonymes.length + publicationsAnonymes.length + annoncesAnonymes.length,
      fichiers: nbFichiers,
      annonces: nbAnnonces,
      publications: nbPublications,
      evenements: nbEvenements,
    },
    contenusAnonymes: {
      messages: messagesAnonymes.map((m) => ({
        id: m.id,
        type: 'MESSAGE',
        texte: m.texte,
        salon: m.salon,
        auteur: m.auteur,
        createdAt: m.createdAt,
      })),
      publications: publicationsAnonymes.map((p) => ({
        id: p.id,
        type: 'PUBLICATION',
        titre: p.titre,
        texte: p.texte,
        auteur: p.auteur,
        createdAt: p.createdAt,
      })),
      annonces: annoncesAnonymes.map((a) => ({
        id: a.id,
        type: 'ANNONCE',
        titre: a.titre,
        texte: a.texte,
        auteur: a.auteur,
        createdAt: a.createdAt,
      })),
    },
    messagesSalonsRecents: messagesSalonsRecents.map((m) => ({
      id: m.id,
      texte: m.texte,
      anonyme: m.anonyme,
      salon: m.salon,
      auteur: m.auteur,
      createdAt: m.createdAt,
    })),
    messagesPrivesRecents: messagesPrivesRecents.map((m) => ({
      id: m.id,
      texte: m.texte,
      luAt: m.luAt,
      auteur: m.auteur,
      destinataire: m.destinataire,
      createdAt: m.createdAt,
    })),
  });
});

export default router;
