import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { io as ioClient } from 'socket.io-client';
import { createServer } from '../src/server.js';
import { prisma, disconnectPrisma } from '../src/db/prisma.js';
import { ROLES, SALON_TYPES } from '../src/db/constants.js';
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
let salonGeneral;
let salonDeep;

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

function emitAck(client, event, payload) {
  return new Promise((resolve) => {
    client.emit(event, payload, resolve);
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

  const salons = await prisma.salon.findMany({ where: { classeId: admin.classeId } });
  salonGeneral = salons.find((s) => s.type === SALON_TYPES.GENERAL);
  salonDeep = salons.find((s) => s.nom === 'Apprentissage Profond');

  ({ app, server, io } = createServer());
  await new Promise((resolve) => server.listen(0, resolve));
  url = `http://localhost:${server.address().port}`;
});

afterAll(async () => {
  io.close();
  await new Promise((resolve) => server.close(resolve));
  await disconnectPrisma();
});

describe('Salons et contrôle d’accès', () => {
  it('liste les salons de la classe avec Général en premier', async () => {
    const res = await request(app)
      .get('/api/salons')
      .set('Authorization', `Bearer ${inesToken}`);

    expect(res.status).toBe(200);
    expect(res.body.salons.length).toBeGreaterThanOrEqual(3);
    expect(res.body.salons[0].nom).toBe('Général');
    expect(res.body.salons[0].type).toBe(SALON_TYPES.GENERAL);
  });

  it('autorise la création de salon aux délégués/admin et renvoie 403 aux étudiants', async () => {
    const forbidden = await request(app)
      .post('/api/salons')
      .set('Authorization', `Bearer ${inesToken}`)
      .send({ nom: 'Salon Interdit', type: SALON_TYPES.PROJET });
    expect(forbidden.status).toBe(403);

    const created = await request(app)
      .post('/api/salons')
      .set('Authorization', `Bearer ${delegueToken}`)
      .send({ nom: 'Vision par Ordinateur', type: SALON_TYPES.MATIERE });
    expect(created.status).toBe(201);
    expect(created.body.salon).toMatchObject({
      nom: 'Vision par Ordinateur',
      type: SALON_TYPES.MATIERE,
    });

    // Doublon refusé
    const dup = await request(app)
      .post('/api/salons')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nom: 'Vision par Ordinateur', type: SALON_TYPES.MATIERE });
    expect(dup.status).toBe(409);

    // Impossible de supprimer Général
    const delGeneral = await request(app)
      .delete(`/api/salons/${salonGeneral.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delGeneral.status).toBe(400);

    // Un délégué ne peut pas supprimer un salon ; l'admin oui
    const delDelegue = await request(app)
      .delete(`/api/salons/${created.body.salon.id}`)
      .set('Authorization', `Bearer ${delegueToken}`);
    expect(delDelegue.status).toBe(403);

    const delAdmin = await request(app)
      .delete(`/api/salons/${created.body.salon.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delAdmin.status).toBe(200);
  });

  it('empêche un membre d’une autre classe de lire, écrire ou rejoindre un salon (REST + Socket.IO)', async () => {
    const autreClasse = await prisma.classe.create({
      data: { nom: 'Autre Promo', codeInvitation: 'AUTRE-PROMO-99' },
    });
    const intrus = await prisma.user.create({
      data: {
        nom: 'Externe',
        email: 'externe@samsi.local',
        motDePasseHash: 'hash',
        role: ROLES.ETUDIANT,
        classeId: autreClasse.id,
      },
    });
    const intrusToken = signToken(intrus);

    const getRes = await request(app)
      .get(`/api/salons/${salonGeneral.id}/messages`)
      .set('Authorization', `Bearer ${intrusToken}`);
    expect(getRes.status).toBe(403);

    const postRes = await request(app)
      .post(`/api/salons/${salonGeneral.id}/messages`)
      .set('Authorization', `Bearer ${intrusToken}`)
      .send({ texte: 'Tentative intrusion' });
    expect(postRes.status).toBe(403);

    const clientIntrus = await connectClient(intrusToken);
    const joinAck = await emitAck(clientIntrus, 'salon:join', salonGeneral.id);
    clientIntrus.close();
    expect(joinAck.ok).toBe(false);
    expect(joinAck.error).toMatch(/pas accès/);

    await prisma.classe.delete({ where: { id: autreClasse.id } });
  });
});

describe('Historique paginé, réponses et anonymat (REST)', () => {
  it('masque l’auteur réel d’un message anonyme aux étudiants/délégués mais le révèle à l’admin', async () => {
    const resEtudiant = await request(app)
      .get(`/api/salons/${salonGeneral.id}/messages`)
      .set('Authorization', `Bearer ${inesToken}`);
    const resDelegue = await request(app)
      .get(`/api/salons/${salonGeneral.id}/messages`)
      .set('Authorization', `Bearer ${delegueToken}`);
    const resAuteur = await request(app)
      .get(`/api/salons/${salonGeneral.id}/messages`)
      .set('Authorization', `Bearer ${thomasToken}`);
    const resAdmin = await request(app)
      .get(`/api/salons/${salonGeneral.id}/messages`)
      .set('Authorization', `Bearer ${adminToken}`);

    const anonVuEtudiant = resEtudiant.body.messages.find((m) => m.anonyme);
    const anonVuDelegue = resDelegue.body.messages.find((m) => m.anonyme);
    const anonVuAuteur = resAuteur.body.messages.find((m) => m.anonyme);
    const anonVuAdmin = resAdmin.body.messages.find((m) => m.anonyme);

    expect(anonVuEtudiant.auteur).toEqual({ id: null, nom: 'Anonyme', role: null });
    expect(anonVuEtudiant.auteurId).toBeNull();
    expect(anonVuEtudiant.estMoi).toBe(false);

    expect(anonVuDelegue.auteur).toEqual({ id: null, nom: 'Anonyme', role: null });
    expect(anonVuDelegue.auteurId).toBeNull();

    expect(anonVuAuteur.auteur).toEqual({ id: null, nom: 'Anonyme', role: null });
    expect(anonVuAuteur.estMoi).toBe(true);

    expect(anonVuAdmin.anonyme).toBe(true);
    expect(anonVuAdmin.auteurId).toBe(thomas.id);
    expect(anonVuAdmin.auteur.nom).toBe('Thomas Girard');
  });

  it('pagine l’historique par curseur sans doublon et valide les réponses (parentId)', async () => {
    const page1 = await request(app)
      .get(`/api/salons/${salonGeneral.id}/messages?limit=2`)
      .set('Authorization', `Bearer ${inesToken}`);
    expect(page1.status).toBe(200);
    expect(page1.body.messages).toHaveLength(2);
    expect(page1.body.hasMore).toBe(true);
    expect(page1.body.nextCursor).toBeTypeOf('string');

    const page2 = await request(app)
      .get(`/api/salons/${salonGeneral.id}/messages?limit=2&cursor=${page1.body.nextCursor}`)
      .set('Authorization', `Bearer ${inesToken}`);
    expect(page2.status).toBe(200);
    expect(page2.body.messages).toHaveLength(2);

    const ids = [...page2.body.messages, ...page1.body.messages].map((m) => m.id);
    expect(new Set(ids).size).toBe(4);

    // Vérifie qu'on ne peut pas citer un message d'un autre salon
    const otherSalonMsg = await prisma.message.findFirst({ where: { salonId: salonDeep.id } });
    const badReply = await request(app)
      .post(`/api/salons/${salonGeneral.id}/messages`)
      .set('Authorization', `Bearer ${inesToken}`)
      .send({ texte: 'Mauvaise citation', parentId: otherSalonMsg.id });
    expect(badReply.status).toBe(400);
  });
});

describe('Messagerie temps réel Socket.IO (< 2s et étanchéité de l’anonymat)', () => {
  it('diffuse en direct un message normal et un message anonyme en moins de 2 secondes', async () => {
    const [clientInes, clientDelegue, clientAdmin] = await Promise.all([
      connectClient(inesToken),
      connectClient(delegueToken),
      connectClient(adminToken),
    ]);

    try {
      const joins = await Promise.all([
        emitAck(clientInes, 'salon:join', salonGeneral.id),
        emitAck(clientDelegue, 'salon:join', salonGeneral.id),
        emitAck(clientAdmin, 'salon:join', salonGeneral.id),
      ]);
      expect(joins.every((j) => j.ok)).toBe(true);

      // 1) Message normal envoyé par Inès : reçu par Lucas et Nadia en < 2s
      const pDelegue = waitForEvent(clientDelegue, 'message:new');
      const pAdmin = waitForEvent(clientAdmin, 'message:new');
      const start = performance.now();

      const sendAck = await emitAck(clientInes, 'message:send', {
        salonId: salonGeneral.id,
        texte: 'Bonjour @Lucas Moreau, test temps réel !',
      });
      const [recuDelegue, recuAdmin] = await Promise.all([pDelegue, pAdmin]);
      const elapsedMs = performance.now() - start;

      expect(sendAck.ok).toBe(true);
      expect(elapsedMs).toBeLessThan(2000);
      expect(recuDelegue.texte).toBe('Bonjour @Lucas Moreau, test temps réel !');
      expect(recuDelegue.auteur.nom).toBe('Inès Haddad');
      expect(recuAdmin.id).toBe(sendAck.message.id);

      // 2) Message ANONYME envoyé par Inès :
      //    Lucas (délégué) reçoit "Anonyme" sans auteurId ; Nadia (admin) reçoit l'identité réelle
      const pAnonDelegue = waitForEvent(clientDelegue, 'message:new');
      const pAnonAdmin = waitForEvent(clientAdmin, 'message:new');

      const anonAck = await emitAck(clientInes, 'message:send', {
        salonId: salonGeneral.id,
        texte: 'Question posée anonymement en direct',
        anonyme: true,
        parentId: sendAck.message.id,
      });
      const [anonDelegue, anonAdmin] = await Promise.all([pAnonDelegue, pAnonAdmin]);

      expect(anonAck.ok).toBe(true);
      expect(anonDelegue.anonyme).toBe(true);
      expect(anonDelegue.auteur).toEqual({ id: null, nom: 'Anonyme', role: null });
      expect(anonDelegue.auteurId).toBeNull();
      expect(anonDelegue.parent.id).toBe(sendAck.message.id);

      expect(anonAdmin.anonyme).toBe(true);
      expect(anonAdmin.auteurId).toBe(ines.id);
      expect(anonAdmin.auteur.nom).toBe('Inès Haddad');

      // 3) Suppression : Thomas ne peut pas supprimer le message anonyme d'Inès (403)
      const forbiddenDel = await request(app)
        .delete(`/api/salons/${salonGeneral.id}/messages/${anonAck.message.id}`)
        .set('Authorization', `Bearer ${thomasToken}`);
      expect(forbiddenDel.status).toBe(403);

      // Inès peut supprimer son propre message anonyme -> événement message:deleted reçu en direct
      const pDeleted = waitForEvent(clientDelegue, 'message:deleted');
      const okDel = await request(app)
        .delete(`/api/salons/${salonGeneral.id}/messages/${anonAck.message.id}`)
        .set('Authorization', `Bearer ${inesToken}`);
      expect(okDel.status).toBe(200);
      const deletedEvent = await pDeleted;
      expect(deletedEvent).toEqual({ id: anonAck.message.id, salonId: salonGeneral.id });

      // Admin peut supprimer le premier message d'Inès
      const adminDel = await request(app)
        .delete(`/api/salons/${salonGeneral.id}/messages/${sendAck.message.id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminDel.status).toBe(200);
    } finally {
      clientInes.close();
      clientDelegue.close();
      clientAdmin.close();
    }
  });
});
