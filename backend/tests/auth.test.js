import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma, disconnectPrisma } from '../src/db/prisma.js';
import { ROLES, SALON_TYPES } from '../src/db/constants.js';
import { DEMO_CLASSE_CODE, DEMO_PASSWORD, seedDatabase } from '../prisma/seed.js';

const app = createApp();

beforeAll(async () => {
  await prisma.classe.deleteMany();
  await seedDatabase(prisma, { force: true });
});

afterAll(async () => {
  await disconnectPrisma();
});

describe('Authentification et rôles', () => {
  it("crée le premier compte d'une nouvelle classe en tant qu'ADMIN et le deuxième en ETUDIANT", async () => {
    const nouvelleClasse = await prisma.classe.create({
      data: { nom: 'Master IA — Promo Test', codeInvitation: 'PROMO-TEST-01' },
    });

    // Premier compte -> devient ADMIN
    const res1 = await request(app).post('/api/auth/register').send({
      nom: 'Première Utilisatrice',
      email: 'Premiere@Samsi.Local',
      motDePasse: 'MotDePasse123',
      codeInvitation: 'promo-test-01', // casse insensible
    });

    expect(res1.status).toBe(201);
    expect(res1.body.token).toBeTypeOf('string');
    expect(res1.body.user).toMatchObject({
      nom: 'Première Utilisatrice',
      email: 'premiere@samsi.local',
      role: ROLES.ADMIN,
      classeId: nouvelleClasse.id,
    });
    expect(res1.body.user.motDePasseHash).toBeUndefined();
    expect(res1.body.user.classe.codeInvitation).toBe('PROMO-TEST-01');

    // Le salon Général a été créé automatiquement pour cette nouvelle classe
    const salonGeneral = await prisma.salon.findFirst({
      where: { classeId: nouvelleClasse.id, type: SALON_TYPES.GENERAL },
    });
    expect(salonGeneral).not.toBeNull();

    // Deuxième compte -> devient ETUDIANT
    const res2 = await request(app).post('/api/auth/register').send({
      nom: 'Deuxième Étudiant',
      email: 'deuxieme@samsi.local',
      motDePasse: 'MotDePasse123',
      codeInvitation: 'PROMO-TEST-01',
    });

    expect(res2.status).toBe(201);
    expect(res2.body.user.role).toBe(ROLES.ETUDIANT);
    expect(res2.body.user.classe.codeInvitation).toBeUndefined();

    // Isolation entre classes : un membre de la classe test ne voit que sa classe
    const resMembres = await request(app)
      .get('/api/classe/membres')
      .set('Authorization', `Bearer ${res2.body.token}`);

    expect(resMembres.status).toBe(200);
    expect(resMembres.body.membres).toHaveLength(2);
    // Minimisation : l'étudiant voit son propre email mais pas celui de l'autre membre
    const selfRow = resMembres.body.membres.find((m) => m.id === res2.body.user.id);
    const otherRow = resMembres.body.membres.find((m) => m.id === res1.body.user.id);
    expect(selfRow.email).toBe('deuxieme@samsi.local');
    expect(otherRow.email).toBeUndefined();

    // L'admin voit les e-mails des membres de sa classe
    const resMembresAdmin = await request(app)
      .get('/api/classe/membres')
      .set('Authorization', `Bearer ${res1.body.token}`);
    expect(resMembresAdmin.body.membres.every((m) => typeof m.email === 'string')).toBe(true);

    // Nettoyage de la classe de test
    await prisma.classe.delete({ where: { id: nouvelleClasse.id } });
  });

  it("refuse l'inscription avec un code d'invitation invalide", async () => {
    const res = await request(app).post('/api/auth/register').send({
      nom: 'Intrus',
      email: 'intrus@samsi.local',
      motDePasse: 'MotDePasse123',
      codeInvitation: 'MAUVAIS-CODE',
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Code d'invitation invalide/);
  });

  it("refuse les données d'inscription invalides (Zod) et les doublons d'e-mail", async () => {
    const bad = await request(app).post('/api/auth/register').send({
      nom: 'A',
      email: 'pas-un-mail',
      motDePasse: 'court',
      codeInvitation: DEMO_CLASSE_CODE,
    });
    expect(bad.status).toBe(400);
    expect(bad.body.details.length).toBeGreaterThanOrEqual(3);

    const dup = await request(app).post('/api/auth/register').send({
      nom: 'Doublon Nadia',
      email: 'NADIA.BENALI@SAMSI.LOCAL',
      motDePasse: 'MotDePasse123',
      codeInvitation: DEMO_CLASSE_CODE,
    });
    expect(dup.status).toBe(409);
    expect(dup.body.error).toMatch(/existe déjà/);
  });

  it('permet la connexion, la consultation du profil (/me) et la déconnexion', async () => {
    const login = await request(app).post('/api/auth/login').send({
      email: 'ines.haddad@samsi.local',
      motDePasse: DEMO_PASSWORD,
    });

    expect(login.status).toBe(200);
    expect(login.body.token).toBeTypeOf('string');
    expect(login.body.user.role).toBe(ROLES.ETUDIANT);
    expect(login.body.user.motDePasseHash).toBeUndefined();

    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('ines.haddad@samsi.local');

    const logout = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${login.body.token}`);
    expect(logout.status).toBe(200);
    expect(logout.body.message).toMatch(/Déconnexion/);
  });

  it("renvoie le même message 401 pour un mauvais mot de passe ou un e-mail inconnu", async () => {
    const r1 = await request(app).post('/api/auth/login').send({
      email: 'ines.haddad@samsi.local',
      motDePasse: 'MauvaisMdp99',
    });
    const r2 = await request(app).post('/api/auth/login').send({
      email: 'inconnu@samsi.local',
      motDePasse: 'MauvaisMdp99',
    });

    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r1.body.error).toBe(r2.body.error);
  });

  it("bloque les routes protégées sans jeton, avec jeton invalide, ou si le compte n'existe plus", async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect(
      (await request(app).get('/api/auth/me').set('Authorization', 'Bearer faux.jeton.jwt')).status,
    ).toBe(401);

    // Crée un compte temporaire puis le supprime : son JWT doit être refusé immédiatement
    const reg = await request(app).post('/api/auth/register').send({
      nom: 'Compte Éphémère',
      email: 'ephemere@samsi.local',
      motDePasse: 'MotDePasse123',
      codeInvitation: DEMO_CLASSE_CODE,
    });
    expect(reg.status).toBe(201);

    await prisma.user.delete({ where: { id: reg.body.user.id } });

    const afterDelete = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${reg.body.token}`);
    expect(afterDelete.status).toBe(401);
  });

  it("applique le contrôle d'accès par rôle (requireRole)", async () => {
    const loginEtudiant = await request(app).post('/api/auth/login').send({
      email: 'ines.haddad@samsi.local',
      motDePasse: DEMO_PASSWORD,
    });
    const loginDelegue = await request(app).post('/api/auth/login').send({
      email: 'lucas.moreau@samsi.local',
      motDePasse: DEMO_PASSWORD,
    });
    const loginAdmin = await request(app).post('/api/auth/login').send({
      email: 'nadia.benali@samsi.local',
      motDePasse: DEMO_PASSWORD,
    });

    const rEtudiant = await request(app)
      .get('/api/classe/invitation')
      .set('Authorization', `Bearer ${loginEtudiant.body.token}`);
    expect(rEtudiant.status).toBe(403);

    const rDelegue = await request(app)
      .get('/api/classe/invitation')
      .set('Authorization', `Bearer ${loginDelegue.body.token}`);
    expect(rDelegue.status).toBe(200);
    expect(rDelegue.body.codeInvitation).toBe(DEMO_CLASSE_CODE);

    const rAdmin = await request(app)
      .get('/api/classe/invitation')
      .set('Authorization', `Bearer ${loginAdmin.body.token}`);
    expect(rAdmin.status).toBe(200);
    expect(rAdmin.body.codeInvitation).toBe(DEMO_CLASSE_CODE);
  });

  it('applique le rate limiting sur /api/auth/login après trop de tentatives', async () => {
    let lastStatus = 401;
    for (let i = 0; i < 27; i += 1) {
      const res = await request(app)
        .post('/api/auth/login')
        .set('x-enable-rate-limit', 'true')
        .send({ email: 'ines.haddad@samsi.local', motDePasse: 'FauxMdp123' });
      lastStatus = res.status;
      if (lastStatus === 429) {
        expect(res.body.error).toMatch(/Trop de tentatives/);
        break;
      }
    }
    expect(lastStatus).toBe(429);
  });

  it("permet à l'administrateur de créer un compte utilisateur avec un rôle choisi, et interdit cette action aux autres", async () => {
    const loginAdmin = await request(app).post('/api/auth/login').send({
      email: 'nadia.benali@samsi.local',
      motDePasse: DEMO_PASSWORD,
    });
    const loginDelegue = await request(app).post('/api/auth/login').send({
      email: 'lucas.moreau@samsi.local',
      motDePasse: DEMO_PASSWORD,
    });
    const loginEtudiant = await request(app).post('/api/auth/login').send({
      email: 'ines.haddad@samsi.local',
      motDePasse: DEMO_PASSWORD,
    });

    const payload = {
      nom: 'Sarah Diallo',
      email: 'sarah.diallo@samsi.local',
      motDePasse: 'Secret2026',
      role: ROLES.DELEGUE,
    };

    // Étudiant et délégué refusés (403)
    expect(
      (await request(app).post('/api/admin/users').set('Authorization', `Bearer ${loginEtudiant.body.token}`).send(payload))
        .status,
    ).toBe(403);
    expect(
      (await request(app).post('/api/admin/users').set('Authorization', `Bearer ${loginDelegue.body.token}`).send(payload))
        .status,
    ).toBe(403);

    // Admin autorisé (201)
    const created = await request(app)
      .post('/api/admin/users')
      .set('Authorization', `Bearer ${loginAdmin.body.token}`)
      .send(payload);
    expect(created.status).toBe(201);
    expect(created.body.user).toMatchObject({
      nom: 'Sarah Diallo',
      email: 'sarah.diallo@samsi.local',
      role: ROLES.DELEGUE,
    });
    expect(created.body.user.motDePasseHash).toBeUndefined();

    // Le compte créé peut se connecter immédiatement
    const loginNew = await request(app).post('/api/auth/login').send({
      email: 'sarah.diallo@samsi.local',
      motDePasse: 'Secret2026',
    });
    expect(loginNew.status).toBe(200);
    expect(loginNew.body.user.role).toBe(ROLES.DELEGUE);

    // Doublon refusé (409)
    const dup = await request(app)
      .post('/api/admin/users')
      .set('Authorization', `Bearer ${loginAdmin.body.token}`)
      .send(payload);
    expect(dup.status).toBe(409);

    // Nettoyage
    await prisma.user.delete({ where: { id: created.body.user.id } });
  });
});
