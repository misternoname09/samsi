import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { ROLES, SALON_TYPES } from '../db/constants.js';
import { signToken } from '../utils/jwt.js';
import { serializeUser } from '../utils/serializers.js';
import { AppError } from '../utils/AppError.js';
import { authenticate } from '../middleware/auth.js';
import { authRateLimiter } from '../middleware/rateLimit.js';
import { storage } from '../storage/index.js';

const router = Router();

// Empreinte bcrypt factice utilisée lorsque l'e-mail n'existe pas pour limiter
// les écarts de temps de réponse entre compte existant et inexistant.
const DUMMY_BCRYPT_HASH = '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

const registerSchema = z.object({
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
  codeInvitation: z
    .string({ error: "Le code d'invitation est requis." })
    .trim()
    .min(1, "Le code d'invitation est requis.")
    .max(64, "Code d'invitation invalide."),
});

const loginSchema = z.object({
  email: z
    .string({ error: "L'adresse e-mail est requise." })
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: 'Adresse e-mail invalide.' })),
  motDePasse: z
    .string({ error: 'Le mot de passe est requis.' })
    .min(1, 'Le mot de passe est requis.')
    .max(128, 'Mot de passe invalide.'),
});

/**
 * POST /api/auth/register
 * Inscription avec un code d'invitation de classe.
 * Le premier compte créé dans une classe devient automatiquement ADMIN
 * (et un salon « Général » est créé si la classe n'en possède pas encore).
 */
router.post('/register', authRateLimiter, async (req, res) => {
  const data = registerSchema.parse(req.body);
  const code = data.codeInvitation.toUpperCase();

  const classe = await prisma.classe.findUnique({
    where: { codeInvitation: code },
  });

  if (!classe) {
    throw AppError.badRequest("Code d'invitation invalide.");
  }

  const existing = await prisma.user.findUnique({
    where: { email: data.email },
    select: { id: true },
  });
  if (existing) {
    throw AppError.conflict('Un compte existe déjà avec cette adresse e-mail.');
  }

  const motDePasseHash = await bcrypt.hash(data.motDePasse, 10);

  let user;
  try {
    user = await prisma.$transaction(async (tx) => {
      const existingCount = await tx.user.count({
        where: { classeId: classe.id },
      });
      const role = existingCount === 0 ? ROLES.ADMIN : ROLES.ETUDIANT;

      const created = await tx.user.create({
        data: {
          nom: data.nom,
          email: data.email,
          motDePasseHash,
          role,
          classeId: classe.id,
        },
        include: { classe: true },
      });

      // Garantit l'existence d'un salon « Général » pour toute nouvelle classe
      const hasGeneral = await tx.salon.findFirst({
        where: { classeId: classe.id, type: SALON_TYPES.GENERAL },
        select: { id: true },
      });
      if (!hasGeneral) {
        await tx.salon.create({
          data: { nom: 'Général', type: SALON_TYPES.GENERAL, classeId: classe.id },
        });
      }

      return created;
    });
  } catch (err) {
    if (err?.code === 'P2002') {
      throw AppError.conflict('Un compte existe déjà avec cette adresse e-mail.');
    }
    throw err;
  }

  const token = signToken(user);
  res.status(201).json({ token, user: serializeUser(user) });
});

/**
 * POST /api/auth/login
 * Connexion par e-mail et mot de passe, renvoie un jeton JWT.
 */
router.post('/login', authRateLimiter, async (req, res) => {
  const data = loginSchema.parse(req.body);

  const user = await prisma.user.findUnique({
    where: { email: data.email },
    include: { classe: true },
  });

  const hashToCheck = user ? user.motDePasseHash : DUMMY_BCRYPT_HASH;
  const valid = await bcrypt.compare(data.motDePasse, hashToCheck);

  if (!user || !valid) {
    throw AppError.unauthorized('Adresse e-mail ou mot de passe incorrect.');
  }

  const token = signToken(user);
  res.json({ token, user: serializeUser(user) });
});

/**
 * POST /api/auth/logout
 * Confirme la déconnexion (le client supprime le jeton JWT localement).
 */
router.post('/logout', authenticate, (_req, res) => {
  res.json({ message: 'Déconnexion réussie.' });
});

const updateProfileSchema = z
  .object({
    nom: z
      .string()
      .trim()
      .min(2, 'Le nom doit contenir au moins 2 caractères.')
      .max(80, 'Le nom ne peut pas dépasser 80 caractères.')
      .optional(),
    ancienMotDePasse: z.string().min(1).max(128).optional(),
    nouveauMotDePasse: z
      .string()
      .min(8, 'Le nouveau mot de passe doit contenir au moins 8 caractères.')
      .max(128, 'Le nouveau mot de passe ne peut pas dépasser 128 caractères.')
      .regex(/[A-Za-zÀ-ÿ]/, 'Le nouveau mot de passe doit contenir au moins une lettre.')
      .regex(/[0-9]/, 'Le nouveau mot de passe doit contenir au moins un chiffre.')
      .optional(),
  })
  .refine((d) => Boolean(d.nom || d.nouveauMotDePasse), {
    message: 'Aucune modification fournie.',
  });

const deleteSelfSchema = z.object({
  motDePasse: z
    .string({ error: 'Veuillez confirmer votre mot de passe actuel.' })
    .min(1, 'Veuillez confirmer votre mot de passe actuel.')
    .max(128),
});

/**
 * GET /api/auth/me
 * Renvoie le profil de l'utilisateur authentifié.
 */
router.get('/me', authenticate, (req, res) => {
  res.json({ user: serializeUser(req.user) });
});

/**
 * PATCH /api/auth/me
 * Permet à l'utilisateur de modifier son nom ou son mot de passe.
 */
router.patch('/me', authenticate, async (req, res) => {
  const data = updateProfileSchema.parse(req.body);
  const updateData = {};

  if (data.nom) {
    updateData.nom = data.nom;
  }

  if (data.nouveauMotDePasse) {
    if (!data.ancienMotDePasse) {
      throw AppError.badRequest('Votre mot de passe actuel est requis pour le modifier.');
    }
    const valid = await bcrypt.compare(data.ancienMotDePasse, req.user.motDePasseHash);
    if (!valid) {
      throw AppError.unauthorized('Mot de passe actuel incorrect.');
    }
    updateData.motDePasseHash = await bcrypt.hash(data.nouveauMotDePasse, 10);
  }

  const updated = await prisma.user.update({
    where: { id: req.user.id },
    data: updateData,
    include: { classe: true },
  });

  res.json({ user: serializeUser(updated) });
});

/**
 * DELETE /api/auth/me
 * Suppression complète par l'utilisateur de son compte, de ses messages,
 * de ses publications et de ses fichiers (droit à l'effacement / RGPD).
 */
router.delete('/me', authenticate, async (req, res) => {
  const { motDePasse } = deleteSelfSchema.parse(req.body);

  const valid = await bcrypt.compare(motDePasse, req.user.motDePasseHash);
  if (!valid) {
    throw AppError.unauthorized('Mot de passe incorrect. Suppression annulée.');
  }

  if (req.user.role === ROLES.ADMIN) {
    const [adminCount, totalMembers] = await Promise.all([
      prisma.user.count({ where: { classeId: req.user.classeId, role: ROLES.ADMIN } }),
      prisma.user.count({ where: { classeId: req.user.classeId } }),
    ]);
    if (adminCount <= 1 && totalMembers > 1) {
      throw AppError.badRequest(
        'Vous êtes le dernier administrateur de la classe. Nommez un autre administrateur avant de supprimer votre compte.',
      );
    }
  }

  const userFiles = await prisma.fichier.findMany({
    where: { auteurId: req.user.id },
    select: { chemin: true },
  });

  await prisma.user.delete({ where: { id: req.user.id } });
  await Promise.all(userFiles.map((f) => storage.delete(f.chemin).catch(() => {})));

  res.json({ message: 'Votre compte, vos messages et vos fichiers ont été définitivement supprimés.' });
});

export default router;
