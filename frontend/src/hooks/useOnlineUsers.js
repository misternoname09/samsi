import { useEffect, useMemo, useState } from 'react';
import { socket } from '../lib/socket.js';

/**
 * Suit en temps réel les membres actuellement en ligne de la classe via Socket.IO.
 * Renvoie un Set d'identifiants utilisateurs.
 */
export function useOnlineUsers() {
  const [ids, setIds] = useState([]);

  useEffect(() => {
    const onPresence = ({ onlineUserIds }) => {
      if (Array.isArray(onlineUserIds)) {
        setIds(onlineUserIds);
      }
    };

    const requestSnapshot = () => {
      if (!socket.connected) return;
      socket.emit('presence:get', (res) => {
        if (res?.ok && Array.isArray(res.onlineUserIds)) {
          setIds(res.onlineUserIds);
        }
      });
    };

    socket.on('presence:update', onPresence);
    socket.on('connect', requestSnapshot);
    requestSnapshot();

    return () => {
      socket.off('presence:update', onPresence);
      socket.off('connect', requestSnapshot);
    };
  }, []);

  return useMemo(() => new Set(ids), [ids]);
}
