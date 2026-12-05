import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { io as ioClient } from 'socket.io-client';
import { createServer } from '../src/server.js';

let server;
let io;
let url;

beforeAll(async () => {
  ({ server, io } = createServer());
  await new Promise((resolve) => server.listen(0, resolve));
  url = `http://localhost:${server.address().port}`;
});

afterAll(async () => {
  io.close();
  await new Promise((resolve) => server.close(resolve));
});

describe('Socket.IO', () => {
  it('accepte une connexion et envoie un message de bienvenue', async () => {
    const client = ioClient(url, { transports: ['websocket'], forceNew: true });
    const msg = await new Promise((resolve, reject) => {
      client.on('bienvenue', resolve);
      client.on('connect_error', reject);
    });
    client.close();
    expect(msg.message).toMatch(/SAMSI/);
  });
});
