import { decodeEntities } from './format.ts';
import type { Book, Session, User } from './types.ts';

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://bok.lektorodd.no/api';
const TIMEOUT_MS = 15000;

export class ApiError extends Error {
  /** 0 = no answer from the server */
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

// The session cookie is kept by the system. Changes also need this token.
let csrfToken: string | null = null;

async function send<T>(method: string, path: string, body?: object): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  let data: any;
  try {
    response = await fetch(API_URL + path, {
      method,
      credentials: 'include',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : null),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    data = await response.json().catch(() => null);
  } catch {
    throw new ApiError('Får ikkje kontakt med Bokbad. Sjekk nettet og prøv igjen.', 0);
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok || !data?.success) {
    throw new ApiError(data?.error ?? 'Noko gjekk gale. Prøv igjen.', response.status || 500);
  }
  if (data.csrf_token) csrfToken = data.csrf_token;
  return data;
}

/** The signed-in user, or null. Also fetches a fresh CSRF token. */
export async function checkAuth(): Promise<User | null> {
  const data = await send<{ authenticated: boolean; user?: User }>('GET', '/auth/check.php');
  return data.authenticated ? data.user! : null;
}

export async function login(username: string, password: string): Promise<User> {
  try {
    const data = await send<{ user: User }>('POST', '/auth/login.php', {
      username,
      password,
      remember_me: true,
    });
    return data.user;
  } catch (e) {
    const messages: Record<number, string> = {
      401: 'Feil brukarnamn eller passord.',
      403: 'Brukaren din har ikkje tilgang til Bokbad.',
      429: 'For mange forsøk. Vent 15 minutt og prøv igjen.',
    };
    if (e instanceof ApiError && messages[e.status]) throw new ApiError(messages[e.status], e.status);
    throw e;
  }
}

export async function logout(): Promise<void> {
  await send('POST', '/auth/logout.php');
  csrfToken = null;
}

export async function fetchBooks(): Promise<Book[]> {
  const { books } = await send<{ books: Book[] }>('GET', '/books/index.php');
  return books.map((b) => ({
    ...b,
    name: decodeEntities(b.name),
    authors: (b.authors ?? []).map(decodeEntities),
  }));
}

export async function fetchSessions(): Promise<Session[]> {
  return (await send<{ sessions: Session[] }>('GET', '/books/reading_sessions.php')).sessions;
}

export async function createSession(payload: object): Promise<void> {
  await send('POST', '/books/reading_sessions.php', payload);
}

export async function updateBook(
  id: number,
  changes: { status?: string; startDate?: string; finishDate?: string }
): Promise<void> {
  await send('PUT', '/books/index.php', { id, ...changes });
}

/** Cover paths can be relative to the server. iOS only loads https. */
export function coverUrl(path: string | null): string | null {
  if (!path) return null;
  if (path.startsWith('/')) return API_URL.replace(/\/api$/, '') + path;
  return /^https?:/.test(path) ? path.replace(/^http:/, 'https:') : null;
}
