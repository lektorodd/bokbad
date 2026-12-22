import { daysAgo, formatMinutes, formatMinutesShort, plural } from './format.ts';
import type { Book, Session } from './types.ts';

/** How far the reader is, in the unit of the book: page, percent or minutes. */
export function position(book: Book): number {
  if (book.format === 'audiobook') return book.current_duration_min;
  if (book.format === 'ebook') return Math.round(book.current_percentage);
  return book.current_page;
}

/** The end of the book in the same unit, or null when the length is unknown. */
export function endPosition(book: Book): number | null {
  if (book.format === 'audiobook') return book.total_duration_min;
  if (book.format === 'ebook') return 100;
  return book.total_pages;
}

export function progress(book: Book): number {
  const end = endPosition(book);
  return end ? Math.min(1, position(book) / end) : 0;
}

/** "Side 141" + "av 232" */
export function progressText(book: Book): { now: string; of: string } {
  const at = position(book);
  if (book.format === 'audiobook') {
    const total = book.total_duration_min;
    return { now: formatMinutes(at), of: total ? `av ${formatMinutesShort(total)}` : '' };
  }
  if (book.format === 'ebook') {
    return { now: `${at} %`, of: book.total_pages ? `av ${book.total_pages} sider` : '' };
  }
  return { now: `Side ${at}`, of: book.total_pages ? `av ${book.total_pages}` : '' };
}

export function percentToPage(percent: number, totalPages: number): number {
  return Math.round((percent / 100) * totalPages);
}

/** What a log entry adds: pages, minutes or, for an e-book of unknown length, percent. */
export function gain(book: Book, to: number): { amount: number; unit: 'pages' | 'minutes' | 'percent' } {
  const from = position(book);
  if (book.format === 'audiobook') return { amount: to - from, unit: 'minutes' };
  if (book.format === 'ebook') {
    if (!book.total_pages) return { amount: to - from, unit: 'percent' };
    return {
      amount: percentToPage(to, book.total_pages) - percentToPage(from, book.total_pages),
      unit: 'pages',
    };
  }
  return { amount: to - from, unit: 'pages' };
}

export function gainText(g: ReturnType<typeof gain>): string {
  if (g.unit === 'minutes') return plural(g.amount, 'minutt', 'minutt');
  if (g.unit === 'percent') return `${g.amount} %`;
  return plural(g.amount, 'side', 'sider');
}

export type LogInput = { to: number; date: string; minutes: number | null; notes: string };

/** The request body for POST /books/reading_sessions.php. */
export function sessionPayload(book: Book, input: LogInput) {
  const base = {
    book_id: book.id,
    session_date: input.date,
    notes: input.notes.trim() || null,
  };
  if (book.format === 'audiobook') {
    // The API wants the absolute position here and works out the time listened
    return { ...base, duration_minutes: input.to };
  }
  if (book.format === 'ebook') {
    return {
      ...base,
      percentage: input.to,
      pages_read: book.total_pages ? percentToPage(input.to, book.total_pages) : 0,
      duration_minutes: input.minutes,
    };
  }
  return { ...base, pages_read: input.to, duration_minutes: input.minutes };
}

export type Entry = {
  id: number;
  book: Book;
  date: string;
  /** "side 129 til 141", empty when unknown */
  range: string;
  pages: number;
  minutes: number;
  notes: string | null;
};

const byTime = (a: Session, b: Session) =>
  a.session_date.localeCompare(b.session_date) || a.id - b.id;

/** Turn raw sessions into log entries, newest first. */
export function toEntries(books: Book[], sessions: Session[]): Entry[] {
  const bookById = new Map(books.map((b) => [b.id, b]));
  const byBook = new Map<number, Session[]>();
  for (const s of sessions) {
    if (!bookById.has(s.book_id)) continue;
    byBook.set(s.book_id, [...(byBook.get(s.book_id) ?? []), s]);
  }

  const entries: { session: Session; entry: Entry }[] = [];
  for (const [bookId, list] of byBook) {
    const book = bookById.get(bookId)!;
    list.sort(byTime);
    const details = book.format === 'audiobook' ? listened(book, list) : pagesRead(book, list);
    list.forEach((session, i) => {
      entries.push({
        session,
        entry: {
          id: session.id,
          book,
          date: session.session_date,
          minutes: session.duration_minutes ?? 0,
          notes: session.notes,
          ...details[i],
        },
      });
    });
  }
  return entries.sort((a, b) => byTime(b.session, a.session)).map((e) => e.entry);
}

/** Pages come from the difference to the previous session of the same book. */
function pagesRead(book: Book, list: Session[]) {
  // null = we don't know where the reader was (e-book sessions from the web app)
  let last: number | null = 0;
  return list.map((s) => {
    if (s.pages_read <= 0) {
      if (book.format === 'ebook' && last === 0) last = null;
      return { range: '', pages: 0 };
    }
    const from = last;
    const to = s.pages_read;
    last = to;
    const total = book.format === 'ebook' ? book.total_pages : null;
    const show = (page: number) => (total ? Math.round((page / total) * 100) : page);
    if (from === null) return { range: total ? `til ${show(to)} %` : `til side ${to}`, pages: 0 };
    return {
      range: total ? `${show(from)} til ${show(to)} %` : `side ${from} til ${to}`,
      pages: Math.max(0, to - from),
    };
  });
}

/** The API stores minutes listened, so walk back from where the listener is now. */
function listened(book: Book, list: Session[]) {
  let to = book.current_duration_min;
  const result = list.map(() => ({ range: '', pages: 0 }));
  for (let i = list.length - 1; i >= 0; i--) {
    const minutes = list[i].duration_minutes ?? 0;
    const from = to - minutes;
    // Corrections and older sessions may not add up: then show only the time
    if (from < 0) break;
    if (minutes) result[i].range = `${formatMinutesShort(from)} til ${formatMinutesShort(to)}`;
    to = from;
  }
  return result;
}

export function groupByDay(entries: Entry[]): { date: string; entries: Entry[] }[] {
  const groups: { date: string; entries: Entry[] }[] = [];
  for (const entry of entries) {
    const last = groups[groups.length - 1];
    if (last?.date === entry.date) last.entries.push(entry);
    else groups.push({ date: entry.date, entries: [entry] });
  }
  return groups;
}

/** "138 sider, 10 timar" */
export function summary(entries: Entry[]): string {
  const pages = entries.reduce((sum, e) => sum + e.pages, 0);
  const minutes = entries.reduce((sum, e) => sum + e.minutes, 0);
  const hours = Math.round(minutes / 60);
  const time = minutes < 60 ? `${minutes} min` : plural(hours, 'time', 'timar');
  return [pages && plural(pages, 'side', 'sider'), minutes && time].filter(Boolean).join(', ');
}

/** Books in progress, last read first, with the date of the last session. */
export function readingNow(books: Book[], sessions: Session[]): { book: Book; last: string | null }[] {
  const latest = new Map<number, Session>();
  for (const s of sessions) {
    const seen = latest.get(s.book_id);
    if (!seen || byTime(s, seen) > 0) latest.set(s.book_id, s);
  }
  return books
    .filter((b) => b.status === 'reading')
    .map((book) => ({ book, session: latest.get(book.id) }))
    .sort((a, b) => {
      if (a.session && b.session) return byTime(b.session, a.session);
      if (a.session || b.session) return a.session ? -1 : 1;
      return b.book.updated_at.localeCompare(a.book.updated_at);
    })
    .map(({ book, session }) => ({ book, last: session?.session_date ?? null }));
}

export function groupByLastRead(list: ReturnType<typeof readingNow>, now: Date) {
  const year = String(now.getFullYear());
  const week = list.filter((b) => b.last && daysAgo(b.last, now) < 7);
  const rest = list.filter((b) => !week.includes(b));
  const thisYear = rest.filter((b) => b.last?.startsWith(year));
  return [
    { title: 'Siste sju dagar', books: week },
    { title: 'Tidlegare i år', books: thisYear },
    { title: 'Ikkje lesne i år', books: rest.filter((b) => !thisYear.includes(b)) },
  ].filter((g) => g.books.length);
}

export function groupByFinishYear(books: Book[]): { year: string; books: Book[] }[] {
  const read = books
    .filter((b) => b.status === 'read')
    .sort((a, b) => (b.finish_date ?? '').localeCompare(a.finish_date ?? ''));
  const groups: { year: string; books: Book[] }[] = [];
  for (const book of read) {
    const year = book.finish_date?.slice(0, 4) ?? 'Utan dato';
    const last = groups[groups.length - 1];
    if (last?.year === year) last.books.push(book);
    else groups.push({ year, books: [book] });
  }
  return groups;
}
