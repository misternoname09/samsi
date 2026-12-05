// En développement SQLite, applique les migrations et peuple la base de démo
// automatiquement au premier `npm run dev` si la base n'existe pas encore.
import { existsSync, readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const rootDir = fileURLToPath(new URL('..', import.meta.url));
const envPath = new URL('../backend/.env', import.meta.url);
const prismaClientEntry = new URL('../node_modules/.prisma/client/index.js', import.meta.url);

function readDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  if (!existsSync(envPath)) return null;
  const match = readFileSync(envPath, 'utf8').match(/^DATABASE_URL=(.+)$/m);
  return match ? match[1].trim().replace(/^["']|["']$/g, '') : null;
}

const dbUrl = readDatabaseUrl();
const isSqlite = dbUrl?.startsWith('file:');

if (isSqlite) {
  const relPath = dbUrl.slice('file:'.length);
  const dbFile = new URL(`../backend/prisma/${relPath}`, import.meta.url);
  if (!existsSync(dbFile) || !existsSync(prismaClientEntry)) {
    console.log('ℹ Initialisation de la base locale SQLite (migration + données de démonstration)…');
    execSync('npm run db:setup -w backend', { cwd: rootDir, stdio: 'inherit' });
  }
}
