import { Router } from 'express';
import { prisma } from '../db/prisma.js';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', service: 'SAMSI', db: 'ok', time: new Date().toISOString() });
  } catch {
    res.status(503).json({ status: 'error', service: 'SAMSI', db: 'unavailable', time: new Date().toISOString() });
  }
});

export default router;
