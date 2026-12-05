// Initialise une base de production vide :
// - Si DEMO_SEED=true : injecte le jeu de données de démonstration complet.
// - Sinon : crée la classe initiale (INIT_CLASSE_NOM / INIT_CLASSE_CODE) et le salon Général,
//   afin que le tout premier compte inscrit devienne automatiquement ADMIN.
import { PrismaClient } from '@prisma/client';
import { SALON_TYPES } from '../src/db/constants.js';
import { seedDatabase } from '../prisma/seed.js';

const prisma = new PrismaClient();

try {
  const existingClasses = await prisma.classe.count();

  if (existingClasses > 0) {
    console.log(`ℹ Base déjà initialisée (${existingClasses} classe(s) existante(s)).`);
  } else if (process.env.DEMO_SEED === 'true') {
    const res = await seedDatabase(prisma);
    console.log(`✔ Données de démonstration injectées (classe « ${res.classe.nom} »).`);
  } else {
    const nom = (process.env.INIT_CLASSE_NOM || 'Master 2 Intelligence Artificielle').trim();
    const codeInvitation = (process.env.INIT_CLASSE_CODE || 'MASTER-IA-2026').trim().toUpperCase();

    const classe = await prisma.classe.create({
      data: {
        nom,
        codeInvitation,
        salons: {
          create: { nom: 'Général', type: SALON_TYPES.GENERAL },
        },
      },
    });
    console.log(`✔ Classe initiale créée : « ${classe.nom} » (code d’invitation : ${classe.codeInvitation}).`);
    console.log('  Le premier compte créé avec ce code deviendra automatiquement Administrateur.');
  }
} finally {
  await prisma.$disconnect();
}
