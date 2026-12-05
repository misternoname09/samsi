import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const backendDir = fileURLToPath(new URL('..', import.meta.url));
const prismaCli = require.resolve('prisma/build/index.js');

/**
 * Prépare la base SQLite dédiée aux tests (prisma/test.db) avant de lancer Vitest.
 */
export function setup() {
  execFileSync(process.execPath, [prismaCli, 'db', 'push', '--skip-generate'], {
    cwd: backendDir,
    env: { ...process.env, DATABASE_URL: 'file:./test.db' },
    stdio: 'pipe',
  });
}
