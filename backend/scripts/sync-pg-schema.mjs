// Génère backend/prisma/schema.postgresql.prisma à partir de schema.prisma
// pour garantir que le schéma de production reste strictement identique au dev.
import { readFileSync, writeFileSync } from 'node:fs';

const sqliteSchemaPath = new URL('../prisma/schema.prisma', import.meta.url);
const pgSchemaPath = new URL('../prisma/schema.postgresql.prisma', import.meta.url);

const source = readFileSync(sqliteSchemaPath, 'utf8');
const pg = source
  .replace(
    /\/\/ Schéma Prisma principal[\s\S]*?generator client/,
    '// Fichier généré automatiquement depuis schema.prisma (ne pas éditer à la main).\n// Régénérer via : npm run db:sync-pg -w backend\n\ngenerator client',
  )
  .replace('provider = "sqlite"', 'provider = "postgresql"');

if (!pg.includes('provider = "postgresql"')) {
  throw new Error('Impossible de substituer le provider SQLite vers PostgreSQL.');
}

writeFileSync(pgSchemaPath, pg);
console.log('✔ backend/prisma/schema.postgresql.prisma synchronisé.');
