// Crée backend/.env à partir de backend/.env.example s'il n'existe pas encore,
// ou complète les clés manquantes (sans jamais écraser les valeurs existantes).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const envPath = new URL('../backend/.env', import.meta.url);
const examplePath = new URL('../backend/.env.example', import.meta.url);

const exampleContent = readFileSync(examplePath, 'utf8');

if (!existsSync(envPath)) {
  const content = exampleContent.replace(
    'A_GENERER_AUTOMATIQUEMENT',
    randomBytes(48).toString('hex'),
  );
  writeFileSync(envPath, content);
  console.log('✔ backend/.env créé avec un secret JWT aléatoire.');
} else {
  const current = readFileSync(envPath, 'utf8');
  const existingKeys = new Set(
    current
      .split(/\r?\n/)
      .map((line) => line.match(/^([A-Z0-9_]+)=/)?.[1])
      .filter(Boolean),
  );

  const missingLines = exampleContent
    .split(/\r?\n/)
    .filter((line) => {
      const key = line.match(/^([A-Z0-9_]+)=/)?.[1];
      return key && !existingKeys.has(key);
    })
    .map((line) => line.replace('A_GENERER_AUTOMATIQUEMENT', randomBytes(48).toString('hex')));

  if (missingLines.length > 0) {
    const sep = current.endsWith('\n') ? '' : '\n';
    writeFileSync(envPath, `${current}${sep}\n# Ajouté automatiquement depuis .env.example\n${missingLines.join('\n')}\n`);
    console.log(`✔ backend/.env complété (${missingLines.map((l) => l.split('=')[0]).join(', ')}).`);
  }
}
