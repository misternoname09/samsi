import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { ROLES, ROLE_VALUES } from '../db/constants.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { serializeUser } from '../utils/serializers.js';
import { AppError } from '../utils/AppError.js';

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

/**
 * GET /api/admin/users
 * Liste tous les comptes de la classe de l'administrateur.
 */
router.get('/users', async (req, res) => {
  const users = await prisma.user.findMany({
    where: { classeId: req.user.classeId },
    include: { classe: true },
    orderBy: { createdAt: 'asc' },
  });
  res.json({ users: users.map(serializeUser) });
});

/**
 * POST /api/admin/users
 * Permet à l'administrateur de créer directement un compte utilisateur dans sa classe
 * avec le rôle choisi (ETUDIANT, DELEGUE ou ADMIN).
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

export default router;
