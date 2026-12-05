import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { io as ioClient } from 'socket.io-client';
import { createServer } from '../src/server.js';
import { prisma, disconnectPrisma } from '../src/db/prisma.js';
import { ROLES } from '../src/db/constants.js';
import { seedDatabase } from '../prisma/seed.js';
import { signToken } from '../src/utils/jwt.js';

let app;
let server;
let io;
let url;

let admin;
let delegue;
let ines;
let thomas;
let adminToken;
let delegueToken;
let inesToken;
let thomasToken;

function connectClient(token) {
  return new Promise((resolve, reject) => {
    const client = ioClient(url, {
      transports: ['websocket'],
      forceNew: true,
      auth: { token },
    });
    client.once('connect', () => resolve(client));
    client.once('connect_error', reject);
  });
}

function waitForEvent(client, event, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout en attendant ${event}`)), timeoutMs);
    client.once(event, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

beforeAll(async () => {
  await prisma.classe.deleteMany();
  await seedDatabase(prisma, { force: true });

  [admin, delegue, ines, thomas] = await Promise.all([
    prisma.user.findUnique({ where: { email: 'nadia.benali@samsi.local' } }),
    prisma.user.findUnique({ where: { email: 'lucas.moreau@samsi.local' } }),
    prisma.user.findUnique({ where: { email: 'ines.haddad@samsi.local' } }),
    prisma.user.findUnique({ where: { email: 'thomas.girard@samsi.local' } }),
  ]);

  adminToken = signToken(admin);
  delegueToken = signToken(delegue);
  inesToken = signToken(ines);
  thomasToken = signToken(thomas);

  ({ app, server, io } = createServer());
  await new Promise((resolve) => server.listen(0, resolve));
  url = `http://localhost:${server.address().port}`;
});

afterAll(async () => {
  io.close();
  await new Promise((resolve) => server.close(resolve));
  await disconnectPrisma();
});

describe('Annonces officielles', () => {
  it('interdit à un étudiant de publier, modifier ou supprimer une annonce (403)', async () => {
    const createForbidden = await request(app)
      .post('/api/annonces')
      .set('Authorization', `Bearer ${inesToken}`)
      .send({ titre: 'Annonce non autorisée', texte: 'Contenu étudiant' });
    expect(createForbidden.status).toBe(403);

    const existing = await prisma.annonce.findFirst({ where: { classeId: admin.classeId } });
    expect(
      (
        await request(app)
          .patch(`/api/annonces/${existing.id}`)
          .set('Authorization', `Bearer ${inesToken}`)
          .send({ epinglee: false })
      ).status,
    ).toBe(403);

    expect(
      (
        await request(app)
          .delete(`/api/annonces/${existing.id}`)
          .set('Authorization', `Bearer ${inesToken}`)
      ).status,
    ).toBe(403);
  });

  it('permet au délégué de publier et épingler une annonce, visible par tous (avec épinglées en tête)', async () => {
    const res = await request(app)
      .post('/api/annonces')
      .set('Authorization', `Bearer ${delegueToken}`)
      .send({
        titre: 'Rappel important soutenance',
        texte: 'Apportez vos slides sur clé USB en secours.',
        epinglee: true,
        anonyme: true,
      });

    expect(res.status).toBe(201);

    // Vue étudiant : auteur masqué, épinglées en premier
    const listEtudiant = await request(app)
      .get('/api/annonces')
      .set('Authorization', `Bearer ${inesToken}`);
    expect(listEtudiant.status).toBe(200);
    expect(listEtudiant.body.annonces[0].epinglee).toBe(true);
    const createdVuEtudiant = listEtudiant.body.annonces.find((a) => a.id === res.body.annonce.id);
    expect(createdVuEtudiant.auteur).toEqual({ id: null, nom: 'Anonyme', role: null });
    expect(createdVuEtudiant.auteurId).toBeNull();

    // Vue admin : auteur réel visible
    const listAdmin = await request(app)
      .get('/api/annonces')
      .set('Authorization', `Bearer ${adminToken}`);
    const createdVuAdmin = listAdmin.body.annonces.find((a) => a.id === res.body.annonce.id);
    expect(createdVuAdmin.auteurId).toBe(delegue.id);
    expect(createdVuAdmin.auteur.nom).toBe('Lucas Moreau');

    // Désépinglage puis nettoyage
    const unpin = await request(app)
      .patch(`/api/annonces/${res.body.annonce.id}`)
      .set('Authorization', `Bearer ${delegueToken}`)
      .send({ epinglee: false });
    expect(unpin.status).toBe(200);
    expect(unpin.body.annonce.epinglee).toBe(false);

    const del = await request(app)
      .delete(`/api/annonces/${res.body.annonce.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(del.status).toBe(200);
  });
});

describe('Publications anonymes (mur de la classe)', () => {
  it("autorise tout étudiant à publier anonymement ; masque aux autres et révèle à l'admin (REST + Socket.IO)", async () => {
    const [clientThomas, clientAdmin] = await Promise.all([
      connectClient(thomasToken),
      connectClient(adminToken),
    ]);

    try {
      const pThomas = waitForEvent(clientThomas, 'publication:created');
      const pAdmin = waitForEvent(clientAdmin, 'publication:created');

      const res = await request(app)
        .post('/api/publications')
        .set('Authorization', `Bearer ${inesToken}`)
        .send({
          titre: 'Boîte à idées anonyme',
          texte: 'Et si on créait un dépôt Git partagé pour les annales ?',
          anonyme: true,
        });

      expect(res.status).toBe(201);
      expect(res.body.publication.estMoi).toBe(true);
      expect(res.body.publication.auteur.nom).toBe('Anonyme');

      const [evThomas, evAdmin] = await Promise.all([pThomas, pAdmin]);
      expect(evThomas.auteur).toEqual({ id: null, nom: 'Anonyme', role: null });
      expect(evThomas.auteurId).toBeNull();

      expect(evAdmin.anonyme).toBe(true);
      expect(evAdmin.auteurId).toBe(ines.id);
      expect(evAdmin.auteur.nom).toBe('Inès Haddad');

      // Thomas ne peut pas supprimer la publication anonyme d'Inès (403)
      const forbiddenDel = await request(app)
        .delete(`/api/publications/${res.body.publication.id}`)
        .set('Authorization', `Bearer ${thomasToken}`);
      expect(forbiddenDel.status).toBe(403);

      // Inès peut supprimer sa propre publication anonyme
      const okDel = await request(app)
        .delete(`/api/publications/${res.body.publication.id}`)
        .set('Authorization', `Bearer ${inesToken}`);
      expect(okDel.status).toBe(200);
    } finally {
      clientThomas.close();
      clientAdmin.close();
    }
  });
});

describe('Agenda et échéances', () => {
  it('interdit à un étudiant d’ajouter ou supprimer une échéance (403)', async () => {
    const res = await request(app)
      .post('/api/evenements')
      .set('Authorization', `Bearer ${inesToken}`)
      .send({
        titre: 'Fausse échéance',
        date: new Date(Date.now() + 86_400_000).toISOString(),
      });
    expect(res.status).toBe(403);
  });

  it("ajoute une échéance en tant que délégué : apparaît dans l'agenda de tous en direct et limite ?prochains=3", async () => {
    const clientInes = await connectClient(inesToken);

    try {
      const pEvent = waitForEvent(clientInes, 'evenement:created');
      const in20Hours = new Date(Date.now() + 20 * 60 * 60 * 1000).toISOString();

      const created = await request(app)
        .post('/api/evenements')
        .set('Authorization', `Bearer ${delegueToken}`)
        .send({
          titre: 'Rendu urgent — Projet MLOps',
          date: in20Hours,
          description: 'Lien GitHub + Dockerfile à déposer avant demain.',
        });

      expect(created.status).toBe(201);
      expect(created.body.evenement.rappelVeille).toBe(true);

      // Reçu en temps réel par Inès
      const evLive = await pEvent;
      expect(evLive.id).toBe(created.body.evenement.id);
      expect(evLive.titre).toBe('Rendu urgent — Projet MLOps');

      // Présent dans l'agenda consulté par un étudiant
      const allRes = await request(app)
        .get('/api/evenements')
        .set('Authorization', `Bearer ${thomasToken}`);
      expect(allRes.status).toBe(200);
      expect(allRes.body.evenements.some((e) => e.id === created.body.evenement.id)).toBe(true);

      // L'accueil ne récupère que les 3 prochaines échéances, triées par date
      const top3 = await request(app)
        .get('/api/evenements?prochains=3')
        .set('Authorization', `Bearer ${thomasToken}`);
      expect(top3.status).toBe(200);
      expect(top3.body.evenements).toHaveLength(3);
      expect(top3.body.evenements[0].id).toBe(created.body.evenement.id);

      // Isolation inter-classe
      const autreClasse = await prisma.classe.create({
        data: { nom: 'Autre Promo Agenda', codeInvitation: 'EXT-AG-99' },
      });
      const externe = await prisma.user.create({
        data: {
          nom: 'Externe Agenda',
          email: 'externe.agenda@samsi.local',
          motDePasseHash: 'hash',
          role: ROLES.DELEGUE,
          classeId: autreClasse.id,
        },
      });
      const externeToken = signToken(externe);

      const extList = await request(app)
        .get('/api/evenements')
        .set('Authorization', `Bearer ${externeToken}`);
      expect(extList.body.evenements).toHaveLength(0);

      const extDel = await request(app)
        .delete(`/api/evenements/${created.body.evenement.id}`)
        .set('Authorization', `Bearer ${externeToken}`);
      expect(extDel.status).toBe(403);

      await prisma.classe.delete({ where: { id: autreClasse.id } });

      // Suppression par le délégué
      const del = await request(app)
        .delete(`/api/evenements/${created.body.evenement.id}`)
        .set('Authorization', `Bearer ${delegueToken}`);
      expect(del.status).toBe(200);
    } finally {
      clientInes.close();
    }
  });
});
