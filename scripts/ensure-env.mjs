// Crée backend/.env à partir de backend/.env.example s'il n'existe pas encore,
// en générant un secret JWT aléatoire. Aucun secret n'est versionné.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const envPath = new URL('../backend/.env', import.meta.url);
const examplePath = new URL('../backend/.env.example', import.meta.url);

if (!existsSync(envPath)) {
  const content = readFileSync(examplePath, 'utf8').replace(
    'A_GENERER_AUTOMATIQUEMENT',
    randomBytes(48).toString('hex'),
  );
  writeFileSync(envPath, content);
  console.log('✔ backend/.env créé avec un secret JWT aléatoire.');
}
