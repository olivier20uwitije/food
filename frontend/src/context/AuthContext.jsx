import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api, { TOKEN_KEY } from '../api/client';

const AuthContext = createContext(null);
const USER_KEY = 'unimeal_user';

function readStoredUser() {
  try {
    const stored = localStorage.getItem(USER_KEY);
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
}

function storeUser(user) {
  try {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_KEY);
  } catch {
    /* Storage can be unavailable in private browsing. */
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(readStoredUser);
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    storeUser(null);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    let active = true;
    async function loadUser() {
      if (!token) {
        storeUser(null);
        if (active) {
          setUser(null);
          setLoading(false);
        }
        return;
      }

      const cachedUser = readStoredUser();

      if (!navigator.onLine && cachedUser) {
        if (active) {
          setUser(cachedUser);
          setLoading(false);
        }
        return;
      }

      try {
        const response = await api.get('/auth/me');
        if (active) {
          setUser(response.data.data.user);
          storeUser(response.data.data.user);
        }
      } catch (error) {
        if (active && error?.response?.status === 401) clearSession();
      } finally {
        if (active) setLoading(false);
      }
    }
    loadUser();
    return () => {
      active = false;
    };
  }, [token, clearSession]);

  useEffect(() => {
    const handler = () => clearSession();
    window.addEventListener('unimeal:logout', handler);
    return () => window.removeEventListener('unimeal:logout', handler);
  }, [clearSession]);

  const login = useCallback(async (credentials) => {
    const response = await api.post('/auth/login', credentials);
    const { token: newToken, user: newUser } = response.data.data;
    localStorage.setItem(TOKEN_KEY, newToken);
    storeUser(newUser);
    setToken(newToken);
    setUser(newUser);
    return newUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // The local session still needs to be cleared.
    }
    clearSession();
  }, [clearSession]);

  const refreshUser = useCallback(async () => {
    const response = await api.get('/auth/me');
    storeUser(response.data.data.user);
    setUser(response.data.data.user);
    return response.data.data.user;
  }, []);

  useEffect(() => {
    function handleOnline() {
      if (token) refreshUser().catch(() => {});
    }
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [token, refreshUser]);

  const value = useMemo(
    () => ({ user, token, loading, login, logout, refreshUser }),
    [user, token, loading, login, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
