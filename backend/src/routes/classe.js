import { Router } from 'express';
import { prisma } from '../db/prisma.js';
import { ROLES } from '../db/constants.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { serializeMember } from '../utils/serializers.js';

const router = Router();

router.use(authenticate);

/**
 * GET /api/classe/info
 * Informations sur la classe de l'utilisateur connecté uniquement.
 */
router.get('/info', async (req, res) => {
  const classe = await prisma.classe.findUnique({
    where: { id: req.user.classeId },
    include: {
      _count: {
        select: { users: true, salons: true, annonces: true, evenements: true, publications: true },
      },
    },
  });

  const canSeeCode = req.user.role === ROLES.ADMIN || req.user.role === ROLES.DELEGUE;

  res.json({
    classe: {
      id: classe.id,
      nom: classe.nom,
      ...(canSeeCode && { codeInvitation: classe.codeInvitation }),
      compteurs: classe._count,
    },
  });
});

/**
 * GET /api/classe/membres
 * Liste les membres de la même classe que l'utilisateur connecté.
 */
router.get('/membres', async (req, res) => {
  const membres = await prisma.user.findMany({
    where: { classeId: req.user.classeId },
    orderBy: [{ createdAt: 'asc' }],
  });

  res.json({
    membres: membres.map((m) => serializeMember(m, req.user)),
  });
});

/**
 * GET /api/classe/invitation
 * Permet au délégué et à l'administrateur de récupérer le code d'invitation.
 */
router.get('/invitation', requireRole(ROLES.DELEGUE, ROLES.ADMIN), (req, res) => {
  res.json({
    codeInvitation: req.user.classe.codeInvitation,
    classe: req.user.classe.nom,
  });
});

export default router;
