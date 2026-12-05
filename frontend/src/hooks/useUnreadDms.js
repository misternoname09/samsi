import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { socket } from '../lib/socket.js';

/**
 * Suit en temps réel le nombre total de messages privés non lus de l'utilisateur connecté.
 */
export function useUnreadDms(userId) {
  const [state, setState] = useState({ userId: null, count: 0 });

  useEffect(() => {
    if (!userId) return undefined;

    let active = true;
    const refresh = () => {
      api('/messages-prives/non-lus')
        .then((data) => {
          if (active) setState({ userId, count: data.totalNonLus ?? 0 });
        })
        .catch(() => {});
    };

    refresh();

    const onUnread = ({ totalNonLus }) => {
      if (active && typeof totalNonLus === 'number') {
        setState({ userId, count: totalNonLus });
      }
    };

    socket.on('dm:unread', onUnread);
    socket.on('connect', refresh);

    return () => {
      active = false;
      socket.off('dm:unread', onUnread);
      socket.off('connect', refresh);
    };
  }, [userId]);

  return userId && state.userId === userId ? state.count : 0;
}
