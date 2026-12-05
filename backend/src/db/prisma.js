import { PrismaClient } from '@prisma/client';
import { config } from '../config/env.js';

const globalForPrisma = globalThis;

export const prisma =
  globalForPrisma.__samsiPrisma ??
  new PrismaClient({
    log: config.env === 'development' ? ['warn', 'error'] : ['error'],
  });

if (!config.isProd) {
  globalForPrisma.__samsiPrisma = prisma;
}

export async function disconnectPrisma() {
  await prisma.$disconnect();
}
