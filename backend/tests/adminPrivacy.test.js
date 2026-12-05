import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma, disconnectPrisma } from '../src/db/prisma.js';
import { ROLES, SALON_TYPES } from '../src/db/constants.js';
import { DEMO_CLASSE_CODE, DEMO_PASSWORD, seedDatabase } from '../prisma/seed.js';
import { signToken } from '../src/utils/jwt.js';

const testUploadDir = fileURLToPath(new URL('../uploads-test', import.meta.url));
const VALID_PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n');

const app = createApp();

let admin;
let delegue;
let ines;
let adminToken;
let delegueToken;
let inesToken;
let salonGeneral;

beforeAll(async () => {
  await rm(testUploadDir, { recursive: true, force: true });
  await prisma.classe.deleteMany();
  await seedDatabase(prisma, { force: true });

  [admin, delegue, ines] = await Promise.all([
    prisma.user.findUnique({ where: { email: 'nadia.benali@samsi.local' } }),
    prisma.user.findUnique({ where: { email: 'lucas.moreau@samsi.local' } }),
    prisma.user.findUnique({ where: { email: 'ines.haddad@samsi.local' } }),
  ]);

  adminToken = signToken(admin);
  delegueToken = signToken(delegue);
  inesToken = signToken(ines);
  salonGeneral = await prisma.salon.findFirst({
    where: { classeId: admin.classeId, type: SALON_TYPES.GENERAL },
  });
});

afterAll(async () => {
  await disconnectPrisma();
  await rm(testUploadDir, { recursive: true, force: true });
});

describe('Administration complète et supervision', () => {
  it('réserve la supervision à l’administrateur (403 pour étudiant et délégué) et révèle les contenus anonymes', async () => {
    expect(
      (await request(app).get('/api/admin/supervision').set('Authorization', `Bearer ${inesToken}`)).status,
    ).toBe(403);
    expect(
      (await request(app).get('/api/admin/supervision').set('Authorization', `Bearer ${delegueToken}`)).status,
    ).toBe(403);

    const res = await request(app)
      .get('/api/admin/supervision')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.stats.membres).toBe(10);
    // Vérifie que l'admin voit les auteurs réels des messages et publications anonymes du seed
    expect(res.body.contenusAnonymes.messages.some((m) => m.auteur.nom === 'Thomas Girard')).toBe(true);
    expect(res.body.contenusAnonymes.publications.some((p) => p.auteur.nom === 'Antoine Roux')).toBe(true);
    // Vérifie que l'admin voit la supervision des MP de sa classe
    expect(res.body.messagesPrivesRecents.length).toBeGreaterThanOrEqual(2);
  });

  it('permet de changer un rôle mais interdit de rétrograder le dernier administrateur', async () => {
    // Impossible de rétrograder le seul admin
    const demoteLast = await request(app)
      .patch(`/api/admin/users/${admin.id}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: ROLES.ETUDIANT });
    expect(demoteLast.status).toBe(400);

    // Promouvoir Inès en DELEGUE puis la repasser en ETUDIANT
    const promote = await request(app)
      .patch(`/api/admin/users/${ines.id}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: ROLES.DELEGUE });
    expect(promote.status).toBe(200);
    expect(promote.body.user.role).toBe(ROLES.DELEGUE);

    const revert = await request(app)
      .patch(`/api/admin/users/${ines.id}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: ROLES.ETUDIANT });
    expect(revert.status).toBe(200);
    expect(revert.body.user.role).toBe(ROLES.ETUDIANT);
  });

  it("permet à l'admin de modifier le nom et le code d'invitation de la classe", async () => {
    const update = await request(app)
      .patch('/api/admin/classe')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nom: 'Master IA — Promo 2026', regenererCode: true });

    expect(update.status).toBe(200);
    expect(update.body.classe.nom).toBe('Master IA — Promo 2026');
    expect(update.body.classe.codeInvitation).toMatch(/^SAMSI-[A-F0-9]{6}$/);

    // Restaure le code de démo
    const restore = await request(app)
      .patch('/api/admin/classe')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nom: 'Master 2 Intelligence Artificielle', codeInvitation: DEMO_CLASSE_CODE });
    expect(restore.status).toBe(200);
    expect(restore.body.classe.codeInvitation).toBe(DEMO_CLASSE_CODE);
  });
});

describe('Données personnelles — modification de profil et suppression complète du compte', () => {
  it('permet de modifier son nom et son mot de passe puis de supprimer son compte, ses messages et ses fichiers', async () => {
    // Crée un étudiant dédié au test
    const reg = await request(app).post('/api/auth/register').send({
      nom: 'Compte RGPD',
      email: 'rgpd.test@samsi.local',
      motDePasse: 'Initial2026',
      codeInvitation: DEMO_CLASSE_CODE,
    });
    expect(reg.status).toBe(201);
    const { token, user } = reg.body;

    // 1) Modifier le nom et le mot de passe
    const patch = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ nom: 'Compte RGPD Modifié', ancienMotDePasse: 'Initial2026', nouveauMotDePasse: 'Nouveau2026' });
    expect(patch.status).toBe(200);
    expect(patch.body.user.nom).toBe('Compte RGPD Modifié');

    // 2) Crée un message salon, un MP, une publication anonyme et un fichier
    const msgSalon = await request(app)
      .post(`/api/salons/${salonGeneral.id}/messages`)
      .set('Authorization', `Bearer ${token}`)
      .send({ texte: 'Message à effacer', anonyme: true });
    expect(msgSalon.status).toBe(201);

    const dm = await request(app)
      .post(`/api/messages-prives/avec/${ines.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ texte: 'MP à effacer' });
    expect(dm.status).toBe(201);

    const pub = await request(app)
      .post('/api/publications')
      .set('Authorization', `Bearer ${token}`)
      .send({ titre: 'Pub à effacer', texte: 'Contenu RGPD', anonyme: true });
    expect(pub.status).toBe(201);

    const upload = await request(app)
      .post(`/api/fichiers/salon/${salonGeneral.id}`)
      .set('Authorization', `Bearer ${token}`)
      .attach('fichier', VALID_PDF, { filename: 'rgpd.pdf', contentType: 'application/pdf' });
    expect(upload.status).toBe(201);

    const dbFile = await prisma.fichier.findUnique({ where: { id: upload.body.fichier.id } });
    const fullDiskPath = path.resolve(testUploadDir, dbFile.chemin);
    expect(existsSync(fullDiskPath)).toBe(true);

    // 3) Suppression refusée avec mauvais mot de passe
    const badDel = await request(app)
      .delete('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ motDePasse: 'MauvaisMotDePasse' });
    expect(badDel.status).toBe(401);

    // 4) Suppression refusée pour le dernier admin
    const adminLastDel = await request(app)
      .delete('/api/auth/me')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ motDePasse: DEMO_PASSWORD });
    expect(adminLastDel.status).toBe(400);

    // 5) Suppression réussie pour l'étudiant avec le bon mot de passe
    const okDel = await request(app)
      .delete('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ motDePasse: 'Nouveau2026' });
    expect(okDel.status).toBe(200);

    // Tout est effacé (compte, messages, publication, fichier DB + disque) et le JWT ne fonctionne plus
    expect(await prisma.user.findUnique({ where: { id: user.id } })).toBeNull();
    expect(await prisma.message.findUnique({ where: { id: msgSalon.body.message.id } })).toBeNull();
    expect(await prisma.message.findUnique({ where: { id: dm.body.message.id } })).toBeNull();
    expect(await prisma.publication.findUnique({ where: { id: pub.body.publication.id } })).toBeNull();
    expect(await prisma.fichier.findUnique({ where: { id: upload.body.fichier.id } })).toBeNull();
    expect(existsSync(fullDiskPath)).toBe(false);

    const afterMe = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(afterMe.status).toBe(401);
  });
});
