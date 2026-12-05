import { Server } from 'socket.io';
import { config } from '../config/env.js';

/**
 * Initialise le serveur temps réel. L'authentification des sockets (JWT)
 * et les salons seront ajoutés aux étapes 3 et 4.
 */
export function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: config.clientOrigin },
  });

  io.on('connection', (socket) => {
    socket.emit('bienvenue', { message: 'Connecté au serveur temps réel SAMSI' });
  });

  return io;
}
