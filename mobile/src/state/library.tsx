import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext, useCallback, useContext, useEffect, useState, type ReactNode,
} from 'react';
import { AppState } from 'react-native';

import * as api from '@/lib/api';
import type { Book, Session, User } from '@/lib/types';

const CACHE_KEY = 'library';

type Data = { user: User; books: Book[]; sessions: Session[] };

type Library = {
  /** True until we know whether someone is signed in */
  starting: boolean;
  user: User | null;
  books: Book[];
  sessions: Session[];
  /** Set when the last refresh failed; the data shown is then from last time */
  error: string | null;
  refresh: () => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};

const LibraryContext = createContext<Library | null>(null);

export function useLibrary(): Library {
  const library = useContext(LibraryContext);
  if (!library) throw new Error('useLibrary must be used inside LibraryProvider');
  return library;
}

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [starting, setStarting] = useState(true);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (user: User) => {
    const [books, sessions] = await Promise.all([api.fetchBooks(), api.fetchSessions()]);
    const next = { user, books, sessions };
    setData(next);
    setError(null);
    AsyncStorage.setItem(CACHE_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  const signOut = useCallback(async () => {
    setData(null);
    setError(null);
    await AsyncStorage.clear().catch(() => {});
  }, []);

  const refresh = useCallback(async () => {
    try {
      const user = await api.checkAuth();
      if (user) await load(user);
      else await signOut();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [load, signOut]);

  useEffect(() => {
    (async () => {
      // Show what we had last time at once, then ask the server
      const cached = await AsyncStorage.getItem(CACHE_KEY).catch(() => null);
      if (cached) {
        setData(JSON.parse(cached));
        setStarting(false);
      }
      await refresh();
      setStarting(false);
    })();
    let wasInBackground = false;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') wasInBackground = true;
      if (state === 'active' && wasInBackground) {
        wasInBackground = false;
        refresh();
      }
    });
    return () => subscription.remove();
  }, [refresh]);

  const login = async (username: string, password: string) => {
    const user = await api.login(username, password);
    await load(user);
  };

  const logout = async () => {
    await api.logout();
    await signOut();
  };

  return (
    <LibraryContext.Provider
      value={{
        starting,
        user: data?.user ?? null,
        books: data?.books ?? [],
        sessions: data?.sessions ?? [],
        error,
        refresh,
        login,
        logout,
      }}>
      {children}
    </LibraryContext.Provider>
  );
}
