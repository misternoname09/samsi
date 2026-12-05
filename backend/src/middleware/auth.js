import { prisma } from '../db/prisma.js';
import { verifyToken } from '../utils/jwt.js';
import { AppError } from '../utils/AppError.js';

/**
 * Extrait un jeton Bearer depuis l'en-tête Authorization.
 */
export function extractBearerToken(header) {
  if (typeof header !== 'string') return null;
  const [scheme, token] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) return null;
  return token.trim();
}

/**
 * Vérifie le JWT et charge l'utilisateur à jour depuis la base de données
 * (ainsi un compte supprimé ou dont le rôle a changé est pris en compte immédiatement).
 */
export async function authenticate(req, _res, next) {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    return next(AppError.unauthorized('Authentification requise.'));
  }

  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    return next(AppError.unauthorized('Session invalide ou expirée. Veuillez vous reconnecter.'));
  }

  if (!payload?.sub) {
    return next(AppError.unauthorized('Jeton de session invalide.'));
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    include: { classe: true },
  });

  if (!user) {
    return next(AppError.unauthorized('Ce compte n’existe plus. Veuillez vous reconnecter.'));
  }

  req.user = user;
  return next();
}

/**
 * Contrôle le rôle de l'utilisateur authentifié.
 */
export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(AppError.unauthorized('Authentification requise.'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(AppError.forbidden("Vous n'avez pas les droits nécessaires pour cette action."));
    }
    return next();
  };
}
