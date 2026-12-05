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

  ({ app, server, io } = createServer());
  await new Promise((resolve) => server.listen(0, resolve));
  url = `http://localhost:${server.address().port}`;
});

afterAll(async () => {
  io.close();
  await new Promise((resolve) => server.close(resolve));
  await disconnectPrisma();
});

describe('Messages privés — contrôle d’accès strict', () => {
  it("empêche un étudiant tiers de lire ou supprimer les messages privés d'un autre (403)", async () => {
    // Récupère un message privé échangé entre Inès et Lucas (issu du seed)
    const dmInesLucas = await prisma.message.findFirst({
      where: {
        salonId: null,
        auteurId: delegue.id,
        destinataireId: ines.id,
      },
    });
    expect(dmInesLucas).not.toBeNull();

    // Thomas (tiers) essaie de lire ce message -> 403
    const forbiddenRead = await request(app)
      .get(`/api/messages-prives/message/${dmInesLucas.id}`)
      .set('Authorization', `Bearer ${thomasToken}`);
    expect(forbiddenRead.status).toBe(403);

    // Thomas essaie de supprimer ce message -> 403
    const forbiddenDel = await request(app)
      .delete(`/api/messages-prives/message/${dmInesLucas.id}`)
      .set('Authorization', `Bearer ${thomasToken}`);
    expect(forbiddenDel.status).toBe(403);

    // En ouvrant la conversation avec Lucas, Thomas ne voit AUCUN message entre Inès et Lucas
    const convThomasLucas = await request(app)
      .get(`/api/messages-prives/avec/${delegue.id}`)
      .set('Authorization', `Bearer ${thomasToken}`);
    expect(convThomasLucas.status).toBe(200);
    expect(convThomasLucas.body.messages).toHaveLength(0);

    // Inès (participante) peut lire ce message -> 200
    const okRead = await request(app)
      .get(`/api/messages-prives/message/${dmInesLucas.id}`)
      .set('Authorization', `Bearer ${inesToken}`);
    expect(okRead.status).toBe(200);
    expect(okRead.body.message.id).toBe(dmInesLucas.id);
  });

  it("empêche d'écrire à un utilisateur d'une autre classe (403) ou à soi-même (400)", async () => {
    const selfRes = await request(app)
      .post(`/api/messages-prives/avec/${ines.id}`)
      .set('Authorization', `Bearer ${inesToken}`)
      .send({ texte: 'Message à moi-même' });
    expect(selfRes.status).toBe(400);

    const autreClasse = await prisma.classe.create({
      data: { nom: 'Classe Externe', codeInvitation: 'EXT-MP-99' },
    });
    const externe = await prisma.user.create({
      data: {
        nom: 'Externe MP',
        email: 'externe.mp@samsi.local',
        motDePasseHash: 'hash',
        role: ROLES.ETUDIANT,
        classeId: autreClasse.id,
      },
    });

    const crossRead = await request(app)
      .get(`/api/messages-prives/avec/${externe.id}`)
      .set('Authorization', `Bearer ${inesToken}`);
    expect(crossRead.status).toBe(403);

    const crossSend = await request(app)
      .post(`/api/messages-prives/avec/${externe.id}`)
      .set('Authorization', `Bearer ${inesToken}`)
      .send({ texte: 'Interdit' });
    expect(crossSend.status).toBe(403);

    await prisma.classe.delete({ where: { id: autreClasse.id } });
  });
});

describe('Messages privés — temps réel, non lus et marquage comme lu', () => {
  it('liste les conversations avec le compteur de non lus initial', async () => {
    const res = await request(app)
      .get('/api/messages-prives/conversations')
      .set('Authorization', `Bearer ${inesToken}`);

    expect(res.status).toBe(200);
    expect(res.body.conversations).toHaveLength(9); // 10 membres - soi-même
    expect(res.body.totalNonLus).toBe(1); // Lucas -> Inès non lu dans le seed

    const convLucas = res.body.conversations.find((c) => c.peer.id === delegue.id);
    expect(convLucas.nonLus).toBe(1);
    expect(convLucas.dernierMessage.texte).toMatch(/salle B204/);
  });

  it('envoie un MP en temps réel (< 2s), met à jour le badge non lu puis marque comme lu en direct', async () => {
    const [clientInes, clientThomas, clientDelegue] = await Promise.all([
      connectClient(inesToken),
      connectClient(thomasToken),
      connectClient(delegueToken),
    ]);

    // Vérifie qu'un tiers connecté (Lucas) ne reçoit PAS les MP échangés entre Inès et Thomas
    let leakedToThirdParty = false;
    clientDelegue.on('dm:new', () => {
      leakedToThirdParty = true;
    });

    try {
      const pMsgThomas = waitForEvent(clientThomas, 'dm:new');
      const pUnreadThomas = waitForEvent(clientThomas, 'dm:unread');
      const start = performance.now();

      const sendAck = await emitAck(clientInes, 'dm:send', {
        destinataireId: thomas.id,
        texte: 'Salut Thomas, tu veux travailler sur le TP ce soir ?',
      });

      const [recuThomas, unreadEvent] = await Promise.all([pMsgThomas, pUnreadThomas]);
      const elapsedMs = performance.now() - start;

      expect(sendAck.ok).toBe(true);
      expect(elapsedMs).toBeLessThan(2000);
      expect(recuThomas.texte).toBe('Salut Thomas, tu veux travailler sur le TP ce soir ?');
      expect(recuThomas.auteur.nom).toBe('Inès Haddad');
      expect(recuThomas.luAt).toBeNull();
      expect(unreadEvent.totalNonLus).toBe(1);

      // L'API confirme 1 message non lu pour Thomas
      const unreadApi = await request(app)
        .get('/api/messages-prives/non-lus')
        .set('Authorization', `Bearer ${thomasToken}`);
      expect(unreadApi.body.totalNonLus).toBe(1);

      // Thomas marque la conversation comme lue -> Inès reçoit dm:read en direct
      const pReadInes = waitForEvent(clientInes, 'dm:read');
      const readAck = await emitAck(clientThomas, 'dm:read', { peerId: ines.id });
      const readEvent = await pReadInes;

      expect(readAck.ok).toBe(true);
      expect(readAck.count).toBe(1);
      expect(readAck.totalNonLus).toBe(0);
      expect(readEvent.parUserId).toBe(thomas.id);
      expect(readEvent.luAt).toBeTypeOf('string');

      // Réponse avec parentId valide + refus d'un parentId hors conversation
      const replyRes = await request(app)
        .post(`/api/messages-prives/avec/${ines.id}`)
        .set('Authorization', `Bearer ${thomasToken}`)
        .send({ texte: 'Oui partant à 19h !', parentId: sendAck.message.id });
      expect(replyRes.status).toBe(201);
      expect(replyRes.body.message.parent.id).toBe(sendAck.message.id);

      const salonMsg = await prisma.message.findFirst({ where: { salonId: { not: null } } });
      const badParent = await request(app)
        .post(`/api/messages-prives/avec/${ines.id}`)
        .set('Authorization', `Bearer ${thomasToken}`)
        .send({ texte: 'Citation invalide', parentId: salonMsg.id });
      expect(badParent.status).toBe(400);

      // Pagination par curseur sur la conversation
      const page1 = await request(app)
        .get(`/api/messages-prives/avec/${thomas.id}?limit=1`)
        .set('Authorization', `Bearer ${inesToken}`);
      expect(page1.body.messages).toHaveLength(1);
      expect(page1.body.hasMore).toBe(true);

      const page2 = await request(app)
        .get(`/api/messages-prives/avec/${thomas.id}?limit=1&cursor=${page1.body.nextCursor}`)
        .set('Authorization', `Bearer ${inesToken}`);
      expect(page2.body.messages).toHaveLength(1);
      expect(page2.body.messages[0].id).not.toBe(page1.body.messages[0].id);

      // Suppression par l'auteur -> dm:deleted reçu en direct par le destinataire
      const pDeleted = waitForEvent(clientThomas, 'dm:deleted');
      const delRes = await request(app)
        .delete(`/api/messages-prives/message/${sendAck.message.id}`)
        .set('Authorization', `Bearer ${inesToken}`);
      expect(delRes.status).toBe(200);
      const delEvent = await pDeleted;
      expect(delEvent.id).toBe(sendAck.message.id);

      // Admin peut modérer / supprimer un MP de sa classe
      const adminDel = await request(app)
        .delete(`/api/messages-prives/message/${replyRes.body.message.id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminDel.status).toBe(200);

      expect(leakedToThirdParty).toBe(false);
    } finally {
      clientInes.close();
      clientThomas.close();
      clientDelegue.close();
    }
  });
});
