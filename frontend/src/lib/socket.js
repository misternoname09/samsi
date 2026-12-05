import { io } from 'socket.io-client';

/** Connexion Socket.IO unique, authentifiée par JWT lors de la connexion. */
export const socket = io({ autoConnect: false });

export function connectSocket(token) {
  if (!token) return;
  socket.auth = { token };
  if (socket.connected) {
    socket.disconnect();
  }
  socket.connect();
}

export function disconnectSocket() {
  socket.auth = {};
  if (socket.connected) {
    socket.disconnect();
  }
}
