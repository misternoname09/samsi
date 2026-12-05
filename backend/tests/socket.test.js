import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { io as ioClient } from 'socket.io-client';
import { createServer } from '../src/server.js';
import { prisma, disconnectPrisma } from '../src/db/prisma.js';
import { seedDatabase } from '../prisma/seed.js';
import { signToken } from '../src/utils/jwt.js';

let server;
let io;
let url;
let validToken;

beforeAll(async () => {
  await prisma.classe.deleteMany();
  await seedDatabase(prisma, { force: true });
  const ines = await prisma.user.findUnique({ where: { email: 'ines.haddad@samsi.local' } });
  validToken = signToken(ines);

  ({ server, io } = createServer());
  await new Promise((resolve) => server.listen(0, resolve));
  url = `http://localhost:${server.address().port}`;
});

afterAll(async () => {
  io.close();
  await new Promise((resolve) => server.close(resolve));
  await disconnectPrisma();
});

describe('Socket.IO authentifié', () => {
  it('refuse une connexion sans jeton JWT', async () => {
    const client = ioClient(url, { transports: ['websocket'], forceNew: true });
    const err = await new Promise((resolve) => {
      client.on('connect_error', resolve);
    });
    client.close();
    expect(err.message).toMatch(/Authentification requise/);
  });

  it('refuse une connexion avec un jeton JWT invalide', async () => {
    const client = ioClient(url, {
      transports: ['websocket'],
      forceNew: true,
      auth: { token: 'jeton-invalide' },
    });
    const err = await new Promise((resolve) => {
      client.on('connect_error', resolve);
    });
    client.close();
    expect(err.message).toMatch(/Session invalide/);
  });

  it('accepte une connexion avec un jeton JWT valide et envoie bienvenue', async () => {
    const client = ioClient(url, {
      transports: ['websocket'],
      forceNew: true,
      auth: { token: validToken },
    });
    const msg = await new Promise((resolve, reject) => {
      client.on('bienvenue', resolve);
      client.on('connect_error', reject);
    });
    client.close();
    expect(msg.message).toMatch(/Inès Haddad/);
    expect(msg.user.nom).toBe('Inès Haddad');
  });
});
