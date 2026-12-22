import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

/**
 * A reading timer per book. Only the start time is stored, so it keeps
 * counting when the app is closed. The time is kept until the session is saved.
 */
type Timer = { startedAt: number | null; savedMs: number };

const key = (bookId: number) => `timer:${bookId}`;
const elapsed = (t: Timer) => t.savedMs + (t.startedAt ? Date.now() - t.startedAt : 0);

export function clearTimer(bookId: number): Promise<void> {
  return AsyncStorage.removeItem(key(bookId));
}

export function useTimer(bookId: number) {
  const [timer, setTimer] = useState<Timer>({ startedAt: null, savedMs: 0 });
  const [ms, setMs] = useState(0);

  useEffect(() => {
    AsyncStorage.getItem(key(bookId)).then((value) => {
      if (!value) return;
      const stored: Timer = JSON.parse(value);
      setTimer(stored);
      setMs(elapsed(stored));
    });
  }, [bookId]);

  useEffect(() => {
    if (!timer.startedAt) return;
    const interval = setInterval(() => setMs(elapsed(timer)), 1000);
    return () => clearInterval(interval);
  }, [timer]);

  const store = (next: Timer) => {
    setTimer(next);
    setMs(elapsed(next));
    AsyncStorage.setItem(key(bookId), JSON.stringify(next)).catch(() => {});
  };

  return {
    running: timer.startedAt !== null,
    /** Whole minutes, at least 1 once started */
    minutes: ms ? Math.max(1, Math.round(ms / 60000)) : 0,
    seconds: Math.floor(ms / 1000),
    start: () => store({ startedAt: Date.now(), savedMs: timer.savedMs }),
    stop: () => store({ startedAt: null, savedMs: elapsed(timer) }),
    /** The user typed the time instead */
    reset: () => {
      setTimer({ startedAt: null, savedMs: 0 });
      setMs(0);
      clearTimer(bookId).catch(() => {});
    },
  };
}
