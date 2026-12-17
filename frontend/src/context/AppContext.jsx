import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../utils/api';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tables, setTables] = useState([]);
  const [notice, setNotice] = useState(null);
  const [demo, setDemo] = useState(false);

  const loadTables = useCallback(async () => {
    const res = await api('tablicy/');
    setTables(res.tablicy);
  }, []);

  useEffect(() => {
    api('ya/')
      .then(async (res) => {
        setDemo(Boolean(res.demo));
        if (res.voshel) {
          setUser(res);
          await loadTables();
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [loadTables]);

  const signIn = async (login, parol) => {
    const res = await api('vhod/', { method: 'POST', data: { login, parol } });
    setUser(res);
    setDemo(Boolean(res.demo));
    await loadTables();
  };

  const signOut = async () => {
    await api('vyhod/', { method: 'POST' }).catch(() => {});
    setUser(null);
    setTables([]);
  };

  const notify = useCallback((text, type = 'success') => {
    setNotice({ text, type, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  const value = {
    user,
    loading,
    demo,
    tables,
    isAdmin: user?.rol === 'admin',
    signIn,
    signOut,
    notice,
    notify,
    closeNotice: () => setNotice(null),
    tableMeta: (key) => tables.find((t) => t.key === key),
  };
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  return useContext(AppContext);
}
