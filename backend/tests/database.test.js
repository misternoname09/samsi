import { readFileSync } from 'node:fs';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import bcrypt from 'bcryptjs';
import { prisma, disconnectPrisma } from '../src/db/prisma.js';
import { DEMO_CLASSE_CODE, DEMO_PASSWORD, seedDatabase } from '../prisma/seed.js';
import { ROLES, SALON_TYPES } from '../src/db/constants.js';

beforeAll(async () => {
  await prisma.classe.deleteMany();
  await seedDatabase(prisma, { force: true });
});

afterAll(async () => {
  await disconnectPrisma();
});

describe('Modèle de données et seed de démonstration', () => {
  it('crée 1 classe, 10 comptes, 3 salons, des messages, 2 annonces, 2 publications et 4 échéances', async () => {
    const [classes, users, salons, messages, annonces, publications, evenements] = await Promise.all([
      prisma.classe.findMany(),
      prisma.user.findMany({ orderBy: { createdAt: 'asc' } }),
      prisma.salon.findMany(),
      prisma.message.findMany(),
      prisma.annonce.findMany(),
      prisma.publication.findMany(),
      prisma.evenement.findMany({ orderBy: { date: 'asc' } }),
    ]);

    expect(classes).toHaveLength(1);
    expect(classes[0].codeInvitation).toBe(DEMO_CLASSE_CODE);

    expect(users).toHaveLength(10);
    expect(users.filter((u) => u.role === ROLES.ADMIN)).toHaveLength(1);
    expect(users.filter((u) => u.role === ROLES.DELEGUE)).toHaveLength(1);
    expect(users.filter((u) => u.role === ROLES.ETUDIANT)).toHaveLength(8);
    expect(users[0].role).toBe(ROLES.ADMIN);

    expect(salons).toHaveLength(3);
    expect(salons.some((s) => s.nom === 'Général' && s.type === SALON_TYPES.GENERAL)).toBe(true);

    expect(messages.length).toBeGreaterThanOrEqual(8);
    expect(messages.some((m) => m.parentId !== null)).toBe(true);
    expect(messages.some((m) => m.anonyme === true && m.salonId !== null)).toBe(true);
    expect(messages.some((m) => m.destinataireId !== null && m.luAt === null)).toBe(true);

    expect(annonces).toHaveLength(2);
    expect(annonces.filter((a) => a.epinglee)).toHaveLength(1);

    expect(publications).toHaveLength(2);
    expect(publications.filter((p) => p.anonyme)).toHaveLength(1);

    expect(evenements).toHaveLength(4);
    expect(evenements[0].date.getTime()).toBeGreaterThan(Date.now());
  });

  it('hache les mots de passe avec bcrypt et ne les stocke jamais en clair', async () => {
    const admin = await prisma.user.findUnique({ where: { email: 'nadia.benali@samsi.local' } });
    expect(admin).not.toBeNull();
    expect(admin.motDePasseHash).not.toBe(DEMO_PASSWORD);
    expect(admin.motDePasseHash.startsWith('$2')).toBe(true);
    expect(await bcrypt.compare(DEMO_PASSWORD, admin.motDePasseHash)).toBe(true);
    expect(await bcrypt.compare('mauvais-mot-de-passe', admin.motDePasseHash)).toBe(false);
  });

  it('est idempotent si on le relance sans --force', async () => {
    const result = await seedDatabase(prisma);
    expect(result.skipped).toBe(true);
    expect(await prisma.user.count()).toBe(10);
    expect(await prisma.salon.count()).toBe(3);
  });

  it('supprime en cascade les messages et publications d’un utilisateur sans effacer les réponses des autres', async () => {
    const classe = await prisma.classe.findUnique({ where: { codeInvitation: DEMO_CLASSE_CODE } });
    const salon = await prisma.salon.findFirst({ where: { classeId: classe.id, type: SALON_TYPES.GENERAL } });
    const delegue = await prisma.user.findUnique({ where: { email: 'lucas.moreau@samsi.local' } });

    const tempUser = await prisma.user.create({
      data: {
        nom: 'Compte Temporaire',
        email: 'temp.delete@samsi.local',
        motDePasseHash: 'hash',
        role: ROLES.ETUDIANT,
        classeId: classe.id,
      },
    });

    const parentMsg = await prisma.message.create({
      data: { auteurId: tempUser.id, salonId: salon.id, texte: 'Message qui sera supprimé', anonyme: true },
    });

    const replyByOther = await prisma.message.create({
      data: {
        auteurId: delegue.id,
        salonId: salon.id,
        parentId: parentMsg.id,
        texte: 'Réponse d’un autre membre',
      },
    });

    const pub = await prisma.publication.create({
      data: {
        titre: 'Pub temporaire',
        texte: 'Contenu anonyme temporaire',
        auteurId: tempUser.id,
        classeId: classe.id,
        anonyme: true,
      },
    });

    await prisma.user.delete({ where: { id: tempUser.id } });

    expect(await prisma.message.findUnique({ where: { id: parentMsg.id } })).toBeNull();
    expect(await prisma.publication.findUnique({ where: { id: pub.id } })).toBeNull();

    const survivingReply = await prisma.message.findUnique({ where: { id: replyByOther.id } });
    expect(survivingReply).not.toBeNull();
    expect(survivingReply.parentId).toBeNull();

    // Nettoyage de la réponse de test
    await prisma.message.delete({ where: { id: replyByOther.id } });
  });

  it('garde schema.postgresql.prisma synchronisé avec schema.prisma', () => {
    const sqlite = readFileSync(new URL('../prisma/schema.prisma', import.meta.url), 'utf8');
    const pg = readFileSync(new URL('../prisma/schema.postgresql.prisma', import.meta.url), 'utf8');

    const normalize = (src) =>
      src
        .replace(/^\/\/.*$/gm, '')
        .replace(/provider\s*=\s*"(sqlite|postgresql)"/, 'provider = "<DB>"')
        .trim();

    expect(normalize(pg)).toBe(normalize(sqlite));
    expect(pg).toContain('provider = "postgresql"');
  });
});
