import { rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { io as ioClient } from 'socket.io-client';
import { createServer } from '../src/server.js';
import { prisma, disconnectPrisma } from '../src/db/prisma.js';
import { SALON_TYPES } from '../src/db/constants.js';
import { seedDatabase } from '../prisma/seed.js';
import { signToken } from '../src/utils/jwt.js';
import { S3Storage } from '../src/storage/S3Storage.js';

const testUploadDir = fileURLToPath(new URL('../uploads-test', import.meta.url));
const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

let app;
let server;
let io;
let url;

let delegue;
let ines;
let thomas;
let delegueToken;
let inesToken;
let thomasToken;
let salonGeneral;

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
    if (payload === undefined) client.emit(event, resolve);
    else client.emit(event, payload, resolve);
  });
}

function waitForEvent(client, event, predicate = () => true, timeoutMs = 2500) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      client.off(event, handler);
      reject(new Error(`Timeout en attendant ${event}`));
    }, timeoutMs);
    function handler(data) {
      if (predicate(data)) {
        clearTimeout(timer);
        client.off(event, handler);
        resolve(data);
      }
    }
    client.on(event, handler);
  });
}

beforeAll(async () => {
  await rm(testUploadDir, { recursive: true, force: true });
  await prisma.classe.deleteMany();
  await seedDatabase(prisma, { force: true });

  [delegue, ines, thomas] = await Promise.all([
    prisma.user.findUnique({ where: { email: 'lucas@samsi.com' } }),
    prisma.user.findUnique({ where: { email: 'ines@samsi.com' } }),
    prisma.user.findUnique({ where: { email: 'thomas@samsi.com' } }),
  ]);

  delegueToken = signToken(delegue);
  inesToken = signToken(ines);
  thomasToken = signToken(thomas);

  salonGeneral = await prisma.salon.findFirst({
    where: { classeId: delegue.classeId, type: SALON_TYPES.GENERAL },
  });

  ({ app, server, io } = createServer());
  await new Promise((resolve) => server.listen(0, resolve));
  url = `http://localhost:${server.address().port}`;
});

afterAll(async () => {
  io.close();
  await new Promise((resolve) => server.close(resolve));
  await disconnectPrisma();
  await rm(testUploadDir, { recursive: true, force: true });
});

describe('Réactions emoji en temps réel', () => {
  it('ajoute et retire une réaction sur un message de salon et diffuse via Socket.IO', async () => {
    const msg = await prisma.message.findFirst({ where: { salonId: salonGeneral.id } });
    const clientThomas = await connectClient(thomasToken);

    try {
      await emitAck(clientThomas, 'salon:join', salonGeneral.id);

      const pReact = waitForEvent(clientThomas, 'message:reactions', (d) => d.messageId === msg.id);
      const addRes = await request(app)
        .post(`/api/reactions/${msg.id}`)
        .set('Authorization', `Bearer ${inesToken}`)
        .send({ emoji: '🔥' });

      expect(addRes.status).toBe(200);
      expect(addRes.body.toggled).toBe('added');
      expect(addRes.body.reactions).toEqual([
        expect.objectContaining({ emoji: '🔥', count: 1, parMoi: true }),
      ]);

      const live = await pReact;
      expect(live.reactions[0]).toMatchObject({ emoji: '🔥', count: 1 });

      // Retrait (toggle)
      const removeRes = await request(app)
        .post(`/api/reactions/${msg.id}`)
        .set('Authorization', `Bearer ${inesToken}`)
        .send({ emoji: '🔥' });
      expect(removeRes.status).toBe(200);
      expect(removeRes.body.toggled).toBe('removed');
      expect(removeRes.body.reactions).toHaveLength(0);

      // Emoji non autorisé -> 400
      const badEmoji = await request(app)
        .post(`/api/reactions/${msg.id}`)
        .set('Authorization', `Bearer ${inesToken}`)
        .send({ emoji: '💩' });
      expect(badEmoji.status).toBe(400);
    } finally {
      clientThomas.close();
    }
  });

  it("interdit à un tiers de réagir sur un message privé d'autres étudiants (403)", async () => {
    const dm = await prisma.message.findFirst({
      where: { salonId: null, auteurId: delegue.id, destinataireId: ines.id },
    });

    const forbidden = await request(app)
      .post(`/api/reactions/${dm.id}`)
      .set('Authorization', `Bearer ${thomasToken}`)
      .send({ emoji: '👍' });
    expect(forbidden.status).toBe(403);

    const allowed = await request(app)
      .post(`/api/reactions/${dm.id}`)
      .set('Authorization', `Bearer ${inesToken}`)
      .send({ emoji: '👍' });
    expect(allowed.status).toBe(200);
    expect(allowed.body.toggled).toBe('added');
  });
});

describe('Photos et fichiers en messages privés', () => {
  it('partage une photo en MP en direct, la masque de la page Fichiers publique et bloque les tiers (403)', async () => {
    const clientLucas = await connectClient(delegueToken);

    try {
      const pDm = waitForEvent(clientLucas, 'dm:new', (m) => m.fichiers?.length === 1);

      const upload = await request(app)
        .post(`/api/fichiers/mp/${delegue.id}`)
        .set('Authorization', `Bearer ${inesToken}`)
        .field('texte', 'Capture du schéma')
        .attach('fichier', VALID_PNG, { filename: 'capture_mp.png', contentType: 'image/png' });

      expect(upload.status).toBe(201);
      expect(upload.body.fichier.salonId).toBeNull();
      expect(upload.body.message.fichiers).toHaveLength(1);

      const dmLive = await pDm;
      expect(dmLive.fichiers[0].nom).toBe('capture_mp.png');

      // Le fichier privé N'APPARAÎT PAS dans la liste publique des fichiers de la classe
      const publicFiles = await request(app)
        .get('/api/fichiers')
        .set('Authorization', `Bearer ${thomasToken}`);
      expect(publicFiles.body.fichiers.some((f) => f.id === upload.body.fichier.id)).toBe(false);

      // Thomas (tiers) reçoit 403 s'il tente de télécharger la photo privée
      const forbiddenDl = await request(app)
        .get(`/api/fichiers/${upload.body.fichier.id}/download?inline=1`)
        .set('Authorization', `Bearer ${thomasToken}`);
      expect(forbiddenDl.status).toBe(403);

      // Lucas (destinataire) peut l'afficher directement (?inline=1)
      const okDl = await request(app)
        .get(`/api/fichiers/${upload.body.fichier.id}/download?inline=1`)
        .set('Authorization', `Bearer ${delegueToken}`);
      expect(okDl.status).toBe(200);
      expect(okDl.headers['content-disposition']).toMatch(/^inline;/);

      // Nettoyage
      await request(app)
        .delete(`/api/fichiers/${upload.body.fichier.id}`)
        .set('Authorization', `Bearer ${inesToken}`);
    } finally {
      clientLucas.close();
    }
  });
});

describe('Présence en ligne temps réel et compatibilité Cloudflare R2', () => {
  it('notifie la classe en direct lorsqu’un membre passe en ligne puis hors ligne', async () => {
    const clientThomas = await connectClient(thomasToken);
    try {
      const pOnline = waitForEvent(clientThomas, 'presence:update', (d) =>
        d.onlineUserIds.includes(ines.id),
      );
      const clientInes = await connectClient(inesToken);

      const onlineEvent = await pOnline;
      expect(onlineEvent.onlineUserIds).toContain(ines.id);
      expect(onlineEvent.onlineUserIds).toContain(thomas.id);

      const ack = await emitAck(clientThomas, 'presence:get');
      expect(ack.ok).toBe(true);
      expect(ack.onlineUserIds).toContain(ines.id);

      const pOffline = waitForEvent(
        clientThomas,
        'presence:update',
        (d) => !d.onlineUserIds.includes(ines.id),
      );
      clientInes.close();
      const offlineEvent = await pOffline;
      expect(offlineEvent.onlineUserIds).not.toContain(ines.id);
    } finally {
      clientThomas.close();
    }
  });

  it('configure S3Storage automatiquement avec region=auto pour Cloudflare R2 et charge @aws-sdk/client-s3', async () => {
    const r2 = new S3Storage({
      bucket: 'samsi-r2',
      endpoint: 'https://1234567890.r2.cloudflarestorage.com',
      accessKeyId: 'test-key',
      secretAccessKey: 'test-secret',
    });
    expect(r2.options.region).toBe('auto');
    const { sdk, client } = await r2._getSdkAndClient();
    expect(sdk.PutObjectCommand).toBeTypeOf('function');
    expect(client).toBeDefined();
  });
});
