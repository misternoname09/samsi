import rateLimit from 'express-rate-limit';
import { config } from '../config/env.js';

/**
 * Limite les tentatives d'authentification pour freiner les attaques par force brute.
 * Désactivé par défaut en environnement de test (sauf en-tête de test dédié).
 */
export function createAuthRateLimiter({ windowMs = 15 * 60 * 1000, max = 25 } = {}) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => config.isTest && req.headers['x-enable-rate-limit'] !== 'true',
    message: {
      error: 'Trop de tentatives. Veuillez réessayer dans quelques minutes.',
    },
  });
}

export const authRateLimiter = createAuthRateLimiter();
