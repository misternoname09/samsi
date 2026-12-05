import http from 'node:http';
import { createApp } from './app.js';
import { initSocket } from './socket/index.js';

/** Crée le serveur HTTP + Socket.IO (utilisé aussi par les tests). */
export function createServer() {
  const app = createApp();
  const server = http.createServer(app);
  const io = initSocket(server);
  app.locals.io = io;
  return { app, server, io };
}
