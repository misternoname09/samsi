import { io } from 'socket.io-client';

/** Connexion Socket.IO unique, ouverte à la demande (même domaine que l'app). */
export const socket = io({ autoConnect: false });
