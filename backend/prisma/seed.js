import { pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { ROLES, SALON_TYPES } from '../src/db/constants.js';

export const DEMO_CLASSE_CODE = 'MASTER-IA-2026';
export const DEMO_PASSWORD = 'Samsi2026!';

const DEMO_USERS = [
  { nom: 'Nadia Benali', email: 'nadia.benali@samsi.local', role: ROLES.ADMIN },
  { nom: 'Lucas Moreau', email: 'lucas.moreau@samsi.local', role: ROLES.DELEGUE },
  { nom: 'Inès Haddad', email: 'ines.haddad@samsi.local', role: ROLES.ETUDIANT },
  { nom: 'Thomas Girard', email: 'thomas.girard@samsi.local', role: ROLES.ETUDIANT },
  { nom: 'Camille Laurent', email: 'camille.laurent@samsi.local', role: ROLES.ETUDIANT },
  { nom: 'Youssef Amrani', email: 'youssef.amrani@samsi.local', role: ROLES.ETUDIANT },
  { nom: 'Chloé Petit', email: 'chloe.petit@samsi.local', role: ROLES.ETUDIANT },
  { nom: 'Mehdi Khelifi', email: 'mehdi.khelifi@samsi.local', role: ROLES.ETUDIANT },
  { nom: 'Léa Bernard', email: 'lea.bernard@samsi.local', role: ROLES.ETUDIANT },
  { nom: 'Antoine Roux', email: 'antoine.roux@samsi.local', role: ROLES.ETUDIANT },
];

function joursPlus(nbJours, heure = 18, minute = 0) {
  const date = new Date();
  date.setDate(date.getDate() + nbJours);
  date.setHours(heure, minute, 0, 0);
  return date;
}

/**
 * Peuple la base avec les données de démonstration :
 * 1 classe, 10 comptes, 3 salons, messages (salons + MP + anonyme),
 * 2 annonces, 2 publications (dont 1 anonyme) et 4 échéances.
 */
export async function seedDatabase(prisma, { force = false } = {}) {
  const existing = await prisma.classe.findUnique({
    where: { codeInvitation: DEMO_CLASSE_CODE },
  });

  if (existing && !force) {
    return { skipped: true, classe: existing };
  }

  if (existing && force) {
    await prisma.classe.delete({ where: { id: existing.id } });
  }

  const motDePasseHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  // 1. Classe
  const classe = await prisma.classe.create({
    data: {
      nom: 'Master 2 Intelligence Artificielle',
      codeInvitation: DEMO_CLASSE_CODE,
    },
  });

  // 2. 10 comptes fictifs (créés dans l'ordre pour que l'admin soit le premier)
  const users = [];
  for (const u of DEMO_USERS) {
    const created = await prisma.user.create({
      data: {
        nom: u.nom,
        email: u.email,
        motDePasseHash,
        role: u.role,
        classeId: classe.id,
      },
    });
    users.push(created);
  }

  const [admin, delegue, ines, thomas, camille, youssef, chloe, mehdi, lea, antoine] = users;

  // 3. 3 salons
  const salonGeneral = await prisma.salon.create({
    data: { nom: 'Général', type: SALON_TYPES.GENERAL, classeId: classe.id },
  });
  const salonDeep = await prisma.salon.create({
    data: { nom: 'Apprentissage Profond', type: SALON_TYPES.MATIERE, classeId: classe.id },
  });
  const salonProjet = await prisma.salon.create({
    data: { nom: 'Projet NLP', type: SALON_TYPES.PROJET, classeId: classe.id },
  });

  // 4. Messages (salons + réponse + mention + anonyme + messages privés)
  const maintenant = Date.now();
  const ilYaMinutes = (min) => new Date(maintenant - min * 60_000);

  await prisma.message.create({
    data: {
      auteurId: admin.id,
      salonId: salonGeneral.id,
      texte: 'Bienvenue sur SAMSI ! Toute la promotion Master IA est désormais réunie ici.',
      createdAt: ilYaMinutes(90),
    },
  });

  const msgDelegue = await prisma.message.create({
    data: {
      auteurId: delegue.id,
      salonId: salonGeneral.id,
      texte: "J'ai mis à jour les 4 prochaines échéances dans l'agenda. Pensez à vérifier la date du TP Transformers.",
      createdAt: ilYaMinutes(75),
    },
  });

  await prisma.message.create({
    data: {
      auteurId: ines.id,
      salonId: salonGeneral.id,
      parentId: msgDelegue.id,
      texte: 'Merci @Lucas Moreau ! Est-ce que le notebook doit inclure les courbes de perte sur le jeu de validation ?',
      createdAt: ilYaMinutes(68),
    },
  });

  await prisma.message.create({
    data: {
      auteurId: thomas.id,
      salonId: salonGeneral.id,
      texte: "Est-ce qu'on pourrait organiser une petite séance d'entraide sur l'attention multi-têtes avant le rendu ?",
      anonyme: true,
      createdAt: ilYaMinutes(55),
    },
  });

  const msgDeep1 = await prisma.message.create({
    data: {
      auteurId: camille.id,
      salonId: salonDeep.id,
      texte: "Quelqu'un a réussi à faire converger l'encodeur sur CPU sans dépasser 10 minutes ?",
      createdAt: ilYaMinutes(45),
    },
  });

  await prisma.message.create({
    data: {
      auteurId: youssef.id,
      salonId: salonDeep.id,
      parentId: msgDeep1.id,
      texte: 'Oui @Camille Laurent : réduis batch_size à 16 et passe d_model à 128 pour les tests locaux.',
      createdAt: ilYaMinutes(40),
    },
  });

  await prisma.message.create({
    data: {
      auteurId: chloe.id,
      salonId: salonProjet.id,
      texte: "J'ai nettoyé le jeu de données d'évaluation (1 200 phrases annotées). Je vous le dépose ici ce soir.",
      createdAt: ilYaMinutes(30),
    },
  });

  await prisma.message.create({
    data: {
      auteurId: mehdi.id,
      salonId: salonProjet.id,
      texte: 'Top @Chloé Petit ! Avec @Léa Bernard on prépare le script de métriques F1 pour demain.',
      createdAt: ilYaMinutes(20),
    },
  });

  // Messages privés (1 lu, 1 non lu)
  await prisma.message.create({
    data: {
      auteurId: ines.id,
      destinataireId: delegue.id,
      texte: 'Salut Lucas, tu as eu la confirmation de la salle pour la soutenance ?',
      luAt: ilYaMinutes(15),
      createdAt: ilYaMinutes(18),
    },
  });

  await prisma.message.create({
    data: {
      auteurId: delegue.id,
      destinataireId: ines.id,
      texte: "Oui, ce sera en salle B204 ! Je viens de l'ajouter dans l'agenda.",
      luAt: null,
      createdAt: ilYaMinutes(10),
    },
  });

  // 5. 2 annonces (1 épinglée, 1 standard)
  await prisma.annonce.create({
    data: {
      titre: "Bienvenue sur SAMSI — règles d'usage de la promotion",
      texte:
        "Utilisez les salons par matière pour vos questions techniques et l'agenda pour suivre les rendus. Les messages anonymes sont possibles pour poser vos questions sans hésiter (modérés par l'administrateur).",
      auteurId: delegue.id,
      classeId: classe.id,
      epinglee: true,
      anonyme: false,
      createdAt: ilYaMinutes(120),
    },
  });

  await prisma.annonce.create({
    data: {
      titre: 'Changement de salle — TD Apprentissage Profond',
      texte: 'Le TD de jeudi matin aura exceptionnellement lieu en salle C108 (bâtiment recherche) à 9h30.',
      auteurId: delegue.id,
      classeId: classe.id,
      epinglee: false,
      anonyme: false,
      createdAt: ilYaMinutes(50),
    },
  });

  // 6. 2 publications (dont 1 anonyme)
  await prisma.publication.create({
    data: {
      titre: 'Groupe de révision samedi matin',
      texte: 'Je propose une session de révision en bibliothèque samedi de 10h à 12h30 pour préparer les Transformers.',
      auteurId: lea.id,
      classeId: classe.id,
      anonyme: false,
      createdAt: ilYaMinutes(35),
    },
  });

  await prisma.publication.create({
    data: {
      titre: 'Suggestion : partager les corrigés types après chaque TP',
      texte:
        "Ce serait super utile d'avoir un récapitulatif des bonnes pratiques et erreurs fréquentes après chaque rendu.",
      auteurId: antoine.id,
      classeId: classe.id,
      anonyme: true,
      createdAt: ilYaMinutes(12),
    },
  });

  // 7. 4 échéances (dont 1 demain pour activer le rappel de la veille)
  const evenements = [
    {
      titre: 'Rendu TP Transformers (PyTorch)',
      date: joursPlus(1, 23, 59),
      description: 'Déposer le notebook commenté et les courbes de validation sur le salon Apprentissage Profond.',
      classeId: classe.id,
      createurId: delegue.id,
    },
    {
      titre: 'Soutenance intermédiaire — Projet NLP',
      date: joursPlus(5, 14, 0),
      description: 'Présentation de 15 minutes en salle B204 + 5 minutes de questions sur la méthodologie.',
      classeId: classe.id,
      createurId: delegue.id,
    },
    {
      titre: 'Examen écrit — Apprentissage par renforcement',
      date: joursPlus(12, 9, 30),
      description: 'Durée 2h, documents non autorisés (une feuille recto-verso de formules manuscrites autorisée).',
      classeId: classe.id,
      createurId: delegue.id,
    },
    {
      titre: 'Remise du rapport préliminaire de mémoire',
      date: joursPlus(21, 18, 0),
      description: 'Document PDF de 8 à 10 pages : état de l’art, problématique et protocole expérimental.',
      classeId: classe.id,
      createurId: admin.id,
    },
  ];

  await prisma.evenement.createMany({ data: evenements });

  return {
    skipped: false,
    classe,
    counts: {
      users: users.length,
      salons: 3,
      messages: 10,
      annonces: 2,
      publications: 2,
      evenements: evenements.length,
    },
  };
}

// Exécution directe en ligne de commande : `node prisma/seed.js [--force]`
const isCli = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isCli) {
  const force = process.argv.includes('--force');
  const prisma = new PrismaClient();
  try {
    const result = await seedDatabase(prisma, { force });
    if (result.skipped) {
      console.log(`ℹ Données de démonstration déjà présentes (classe « ${result.classe.nom} », code ${DEMO_CLASSE_CODE}).`);
      console.log('  Utilisez `npm run db:seed -- --force` pour réinitialiser la classe de démo.');
    } else {
      console.log(`✔ Base de démonstration créée pour « ${result.classe.nom} » (code : ${DEMO_CLASSE_CODE})`);
      console.log(
        `  ${result.counts.users} comptes, ${result.counts.salons} salons, ${result.counts.messages} messages, ` +
          `${result.counts.annonces} annonces, ${result.counts.publications} publications, ${result.counts.evenements} échéances.`,
      );
      console.log(`  Mot de passe des comptes de démo : ${DEMO_PASSWORD}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}
