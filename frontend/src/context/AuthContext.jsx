import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthContext } from '../hooks/useAuth.js';
import { api } from '../lib/api.js';
import { getStoredToken, setStoredToken } from '../lib/token.js';
import { connectSocket, disconnectSocket } from '../lib/socket.js';

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getStoredToken());
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(getStoredToken()));

  const clearSession = useCallback(() => {
    setStoredToken(null);
    setToken(null);
    setUser(null);
    disconnectSocket();
  }, []);

  const refreshUser = useCallback(async () => {
    const currentToken = getStoredToken();
    if (!currentToken) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const data = await api('/auth/me', { token: currentToken });
      setUser(data.user);
      connectSocket(currentToken);
      return data.user;
    } catch {
      clearSession();
      return null;
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    const initialToken = getStoredToken();
    if (!initialToken) return undefined;

    let active = true;
    api('/auth/me', { token: initialToken })
      .then((data) => {
        if (!active) return;
        setUser(data.user);
        connectSocket(initialToken);
      })
      .catch(() => {
        if (!active) return;
        clearSession();
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      disconnectSocket();
    };
  }, [clearSession]);

  const login = useCallback(async ({ email, motDePasse }) => {
    const data = await api('/auth/login', {
      method: 'POST',
      body: { email, motDePasse },
    });
    setStoredToken(data.token);
    setToken(data.token);
    setUser(data.user);
    connectSocket(data.token);
    return data.user;
  }, []);

  const register = useCallback(async ({ nom, email, motDePasse, codeInvitation }) => {
    const data = await api('/auth/register', {
      method: 'POST',
      body: { nom, email, motDePasse, codeInvitation },
    });
    setStoredToken(data.token);
    setToken(data.token);
    setUser(data.user);
    connectSocket(data.token);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      if (getStoredToken()) {
        await api('/auth/logout', { method: 'POST' });
      }
    } catch {
      /* Même si le serveur est injoignable, on détruit la session locale */
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const value = useMemo(
    () => ({ user, token, loading, login, register, logout, refreshUser }),
    [user, token, loading, login, register, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
