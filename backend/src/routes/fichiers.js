import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { prisma } from '../db/prisma.js';
import { ROLES } from '../db/constants.js';
import { config } from '../config/env.js';
import { authenticate } from '../middleware/auth.js';
import { AppError } from '../utils/AppError.js';
import { storage } from '../storage/index.js';
import { validateUploadedFile } from '../storage/validation.js';
import { assertSalonAccess, emitSalonMessage, MESSAGE_INCLUDE } from '../services/messages.js';
import { assertPeerInSameClass, countUnreadDirectMessages } from '../services/directMessages.js';
import { serializeMessage } from '../utils/serializers.js';

const router = Router();
router.use(authenticate);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: config.storage.maxFileSize,
    files: 1,
  },
});

const FICHIER_INCLUDE = {
  auteur: { select: { id: true, nom: true, role: true } },
  salon: { select: { id: true, nom: true, type: true, classeId: true } },
  message: {
    select: {
      id: true,
      anonyme: true,
      auteurId: true,
      destinataireId: true,
      flamme: true,
      flammeExpiresAt: true,
    },
  },
};

function serializeFichier(fichier, viewer) {
  const isAdmin = viewer?.role === ROLES.ADMIN;
  const anonyme = Boolean(fichier.message?.anonyme);
  const auteurMasque = anonyme && !isAdmin;
  const estMoi = viewer?.id ? fichier.auteurId === viewer.id : false;

  return {
    id: fichier.id,
    nom: fichier.nom,
    taille: fichier.taille,
    type: fichier.type,
    salonId: fichier.salonId ?? null,
    salon: fichier.salon
      ? { id: fichier.salon.id, nom: fichier.salon.nom, type: fichier.salon.type }
      : null,
    messageId: fichier.messageId ?? null,
    anonyme,
    flamme: Boolean(fichier.message?.flamme),
    auteurMasque,
    estMoi,
    auteurId: auteurMasque ? null : fichier.auteurId,
    auteur: auteurMasque
      ? { id: null, nom: 'Anonyme', role: null }
      : fichier.auteur
        ? { id: fichier.auteur.id, nom: fichier.auteur.nom, role: fichier.auteur.role }
        : { id: null, nom: 'Utilisateur supprimé', role: null },
    createdAt: fichier.createdAt,
  };
}

async function preCheckSalonAccess(req, _res, next) {
  await assertSalonAccess(req.params.salonId, req.user);
  next();
}

async function preCheckPeerAccess(req, _res, next) {
  await assertPeerInSameClass(req.params.peerId, req.user);
  next();
}

/**
 * GET /api/fichiers?salonId=...
 * Liste uniquement les fichiers partagés dans les salons de la classe
 * (n'expose jamais les pièces jointes de messages privés).
 */
router.get('/', async (req, res) => {
  const { salonId } = req.query;

  if (typeof salonId === 'string' && salonId.trim()) {
    await assertSalonAccess(salonId.trim(), req.user);
  }

  const fichiers = await prisma.fichier.findMany({
    where: {
      salonId: { not: null },
      salon: { classeId: req.user.classeId },
      ...(typeof salonId === 'string' && salonId.trim() ? { salonId: salonId.trim() } : {}),
    },
    include: FICHIER_INCLUDE,
    orderBy: { createdAt: 'desc' },
  });

  res.json({
    fichiers: fichiers
      .filter((f) => !f.message?.flamme)
      .map((f) => serializeFichier(f, req.user)),
  });
});

/**
 * POST /api/fichiers/salon/:salonId
 * Envoie un fichier dans un salon (max 20 Mo, PDF / Word / PowerPoint / images).
 */
router.post('/salon/:salonId', preCheckSalonAccess, upload.single('fichier'), async (req, res) => {
  const salonId = req.params.salonId;
  const isFlamme = req.body?.flamme === 'true' || req.body?.flamme === true;
  const { safeName, extension, mimeType } = validateUploadedFile(
    req.file,
    config.storage.maxFileSize,
    { flamme: isFlamme },
  );

  const rawTexte = typeof req.body?.texte === 'string' ? req.body.texte.trim() : '';
  if (rawTexte.length > 4000) {
    throw AppError.badRequest('Le commentaire ne peut pas dépasser 4 000 caractères.');
  }
  const anonyme = req.body?.anonyme === 'true' || req.body?.anonyme === true;

  const storageKey = `${salonId}/${randomUUID()}${extension}`;
  await storage.save({
    key: storageKey,
    buffer: req.file.buffer,
    contentType: mimeType,
  });

  let created;
  try {
    created = await prisma.$transaction(async (tx) => {
      const message = await tx.message.create({
        data: {
          auteurId: req.user.id,
          salonId,
          texte: rawTexte || `Fichier partagé : ${safeName}`,
          anonyme,
          flamme: isFlamme,
          flammeExpiresAt: isFlamme ? new Date(Date.now() + 24 * 60 * 60 * 1000) : null,
        },
      });

      const fichier = await tx.fichier.create({
        data: {
          nom: safeName,
          taille: req.file.size,
          type: mimeType,
          auteurId: req.user.id,
          salonId,
          messageId: message.id,
          chemin: storageKey,
        },
        include: FICHIER_INCLUDE,
      });

      const fullMessage = await tx.message.findUnique({
        where: { id: message.id },
        include: MESSAGE_INCLUDE,
      });

      return { fichier, message: fullMessage };
    });
  } catch (err) {
    await storage.delete(storageKey).catch(() => {});
    throw err;
  }

  const io = req.app.locals.io;
  if (io) {
    emitSalonMessage(io, created.message);
    if (anonyme) {
      io.to(`classe:${req.user.classeId}:admin`).emit(
        'fichier:new',
        serializeFichier(created.fichier, { role: ROLES.ADMIN, id: null }),
      );
      io.to(`classe:${req.user.classeId}:members`).emit(
        'fichier:new',
        serializeFichier(created.fichier, { role: ROLES.ETUDIANT, id: null }),
      );
    } else {
      io.to(`classe:${req.user.classeId}`).emit(
        'fichier:new',
        serializeFichier(created.fichier, { role: ROLES.ETUDIANT, id: null }),
      );
    }
  }

  res.status(201).json({
    fichier: serializeFichier(created.fichier, req.user),
    message: serializeMessage(created.message, req.user),
  });
});

/**
 * POST /api/fichiers/mp/:peerId
 * Envoie une photo ou un fichier dans une conversation privée 1-à-1 (20 Mo max).
 * Strictement réservé aux deux participants (n'apparaît jamais dans les fichiers publics).
 */
router.post('/mp/:peerId', preCheckPeerAccess, upload.single('fichier'), async (req, res) => {
  const peerId = req.params.peerId;
  const isFlamme = req.body?.flamme === 'true' || req.body?.flamme === true;
  const { safeName, extension, mimeType } = validateUploadedFile(
    req.file,
    config.storage.maxFileSize,
    { flamme: isFlamme },
  );

  const rawTexte = typeof req.body?.texte === 'string' ? req.body.texte.trim() : '';
  if (rawTexte.length > 4000) {
    throw AppError.badRequest('Le commentaire ne peut pas dépasser 4 000 caractères.');
  }

  const parentId = typeof req.body?.parentId === 'string' && req.body.parentId.trim() ? req.body.parentId.trim() : null;
  if (parentId) {
    const parent = await prisma.message.findUnique({
      where: { id: parentId },
      select: { id: true, salonId: true, auteurId: true, destinataireId: true },
    });
    const validParent =
      parent &&
      parent.salonId === null &&
      ((parent.auteurId === req.user.id && parent.destinataireId === peerId) ||
        (parent.auteurId === peerId && parent.destinataireId === req.user.id));
    if (!validParent) {
      throw AppError.badRequest('Le message auquel vous répondez ne fait pas partie de cette conversation.');
    }
  }

  const pairKey = [req.user.id, peerId].sort().join('_');
  const storageKey = `mp/${pairKey}/${randomUUID()}${extension}`;
  await storage.save({
    key: storageKey,
    buffer: req.file.buffer,
    contentType: mimeType,
  });

  let created;
  try {
    created = await prisma.$transaction(async (tx) => {
      const message = await tx.message.create({
        data: {
          auteurId: req.user.id,
          destinataireId: peerId,
          salonId: null,
          texte: rawTexte || `Fichier partagé : ${safeName}`,
          parentId,
          anonyme: false,
          luAt: null,
          flamme: isFlamme,
          flammeExpiresAt: isFlamme ? new Date(Date.now() + 24 * 60 * 60 * 1000) : null,
        },
      });

      const fichier = await tx.fichier.create({
        data: {
          nom: safeName,
          taille: req.file.size,
          type: mimeType,
          auteurId: req.user.id,
          salonId: null,
          messageId: message.id,
          chemin: storageKey,
        },
        include: FICHIER_INCLUDE,
      });

      const fullMessage = await tx.message.findUnique({
        where: { id: message.id },
        include: MESSAGE_INCLUDE,
      });

      return { fichier, message: fullMessage };
    });
  } catch (err) {
    await storage.delete(storageKey).catch(() => {});
    throw err;
  }

  const io = req.app.locals.io;
  if (io) {
    io.to(`user:${peerId}`).emit('dm:new', serializeMessage(created.message, { id: peerId, role: ROLES.ETUDIANT }));
    io.to(`user:${req.user.id}`).emit('dm:new', serializeMessage(created.message, req.user));
    const totalNonLus = await countUnreadDirectMessages(peerId);
    io.to(`user:${peerId}`).emit('dm:unread', { totalNonLus });
  }

  res.status(201).json({
    fichier: serializeFichier(created.fichier, req.user),
    message: serializeMessage(created.message, req.user),
  });
});

/**
 * GET /api/fichiers/:fichierId/download
 * Téléchargement contrôlé :
 * - fichier de salon : réservé aux membres de la classe ;
 * - fichier de message privé : strictement réservé aux deux participants.
 */
router.get('/:fichierId/download', async (req, res) => {
  const fichier = await prisma.fichier.findUnique({
    where: { id: req.params.fichierId },
    include: {
      salon: { select: { classeId: true } },
      message: {
        select: {
          auteurId: true,
          destinataireId: true,
          flamme: true,
          flammeExpiresAt: true,
        },
      },
    },
  });

  if (!fichier) {
    throw AppError.notFound('Fichier introuvable.');
  }

  if (fichier.message?.flamme) {
    if (
      !fichier.message.flammeExpiresAt ||
      fichier.message.flammeExpiresAt.getTime() <= Date.now()
    ) {
      throw new AppError(410, 'Cette flamme a expiré.');
    }

    try {
      await prisma.flammeView.create({
        data: {
          messageId: fichier.messageId,
          userId: req.user.id,
        },
      });
    } catch (err) {
      if (err?.code === 'P2002') {
        throw new AppError(410, 'Cette flamme a déjà été ouverte.');
      }
      throw err;
    }
  }

  if (fichier.salonId) {
    if (fichier.salon?.classeId !== req.user.classeId) {
      throw AppError.forbidden("Vous n'avez pas accès à ce fichier.");
    }
  } else {
    const isParticipant =
      fichier.auteurId === req.user.id ||
      fichier.message?.auteurId === req.user.id ||
      fichier.message?.destinataireId === req.user.id;
    if (!isParticipant) {
      throw AppError.forbidden("Vous n'avez pas accès aux pièces jointes d'une conversation privée tierce.");
    }
  }

  const stream = await storage.getStream(fichier.chemin);

  const asciiFallback = fichier.nom.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
  const utf8Encoded = encodeURIComponent(fichier.nom);
  const canInline =
    req.query.inline === '1' &&
    (fichier.type.startsWith('image/') || fichier.type.startsWith('video/'));
  const disposition = canInline ? 'inline' : 'attachment';

  res.setHeader('Content-Type', fichier.type);
  res.setHeader('Content-Length', String(fichier.taille));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Cache-Control',
    fichier.message?.flamme ? 'private, no-store' : 'private, max-age=300',
  );
  res.setHeader(
    'Content-Disposition',
    `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${utf8Encoded}`,
  );

  stream.on('error', () => {
    if (!res.headersSent) {
      res.status(500).json({ error: 'Impossible de lire le fichier.' });
    } else {
      res.destroy();
    }
  });

  stream.pipe(res);
});

/**
 * DELETE /api/fichiers/:fichierId
 * Supprime un fichier (autorisé à son auteur ou à l'administrateur de la classe).
 */
router.delete('/:fichierId', async (req, res) => {
  const fichier = await prisma.fichier.findUnique({
    where: { id: req.params.fichierId },
    include: {
      salon: { select: { classeId: true } },
      auteur: { select: { classeId: true } },
    },
  });

  if (!fichier) {
    throw AppError.notFound('Fichier introuvable.');
  }

  const ownerClasseId = fichier.salon?.classeId ?? fichier.auteur?.classeId;
  if (ownerClasseId !== req.user.classeId) {
    throw AppError.forbidden("Vous n'avez pas accès à ce fichier.");
  }

  const canDelete = fichier.auteurId === req.user.id || req.user.role === ROLES.ADMIN;
  if (!canDelete) {
    throw AppError.forbidden('Vous ne pouvez supprimer que les fichiers que vous avez déposés.');
  }

  await prisma.fichier.delete({ where: { id: fichier.id } });
  await storage.delete(fichier.chemin).catch(() => {});

  if (fichier.salonId) {
    req.app.locals.io?.to(`classe:${req.user.classeId}`).emit('fichier:deleted', {
      id: fichier.id,
      salonId: fichier.salonId,
    });
  }

  res.json({ message: 'Fichier supprimé.' });
});

export default router;
