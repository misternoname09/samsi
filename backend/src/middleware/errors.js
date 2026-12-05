import { ZodError } from 'zod';
import multer from 'multer';
import { AppError } from '../utils/AppError.js';
import { config } from '../config/env.js';

export function notFound(req, _res, next) {
  next(AppError.notFound(`Route introuvable : ${req.method} ${req.originalUrl}`));
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        error: `Le fichier dépasse la taille maximale autorisée de ${config.storage.maxFileSizeMb} Mo.`,
      });
    }
    return res.status(400).json({
      error: "Erreur lors de la réception du fichier (vérifiez le champ 'fichier').",
    });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Données invalides.',
      details: err.issues.map((i) => ({ champ: i.path.join('.'), message: i.message })),
    });
  }

  if (err instanceof AppError) {
    return res.status(err.status).json({ error: err.message, ...(err.details && { details: err.details }) });
  }

  // JSON mal formé envoyé par le client
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Corps de requête JSON invalide.' });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Requête trop volumineuse.' });
  }

  if (!config.isTest) console.error(err);
  return res.status(500).json({ error: 'Erreur interne du serveur.' });
}
