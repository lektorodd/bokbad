// Turns raw reading sessions into what the reader actually did.
//
// The API stores `pages_read` as the page reached, not a count, and for
// audiobooks `duration_minutes` as minutes listened. E-book sessions have the
// page that matches the percentage, or 0 when it is unknown.

const byTime = (a, b) => a.session_date.localeCompare(b.session_date) || a.id - b.id;

/**
 * @typedef {Object} LogEntry
 * @property {Object} book
 * @property {string} date - YYYY-MM-DD
 * @property {'pages'|'percent'|'minutes'} unit - What `from` and `to` are measured in
 * @property {number|null} from - null when unknown
 * @property {number|null} to - null when unknown
 * @property {number} pages - Pages read in the session
 * @property {number} minutes
 */

/**
 * Log entries for the given books, newest first.
 * @param {Object[]} books
 * @param {Object[]} sessions
 * @returns {LogEntry[]}
 */
export function toLogEntries(books, sessions) {
  const sessionsByBook = new Map(books.map((book) => [book.id, { book, list: [] }]));
  for (const session of sessions) sessionsByBook.get(session.book_id)?.list.push(session);

  const rows = [];
  for (const { book, list } of sessionsByBook.values()) {
    list.sort(byTime);
    const details = book.format === 'audiobook' ? listened(book, list) : pagesRead(book, list);
    list.forEach((session, i) => {
      const entry = {
        book,
        date: session.session_date,
        minutes: session.duration_minutes || 0,
        ...details[i]
      };
      rows.push({ session, entry });
    });
  }
  return rows.sort((a, b) => byTime(b.session, a.session)).map((row) => row.entry);
}

/** Pages are the difference from the previous session of the same book. */
function pagesRead(book, list) {
  const total = book.format === 'ebook' ? book.total_pages : null;
  const unit = total ? 'percent' : 'pages';
  const show = (page) => (total ? Math.round((page / total) * 100) : page);
  // null = we don't know where the reader was
  let last = 0;
  return list.map((session) => {
    const to = session.pages_read;
    if (!(to > 0)) {
      if (book.format === 'ebook' && last === 0) last = null;
      return { unit, from: null, to: null, pages: 0 };
    }
    const from = last;
    last = to;
    if (from === null) return { unit, from: null, to: show(to), pages: 0 };
    return { unit, from: show(from), to: show(to), pages: Math.max(0, to - from) };
  });
}

/** Only the minutes are stored, so walk back from the current position. */
function listened(book, list) {
  const unit = 'minutes';
  const result = list.map(() => ({ unit, from: null, to: null, pages: 0 }));
  let to = book.current_duration_min || 0;
  for (let i = list.length - 1; i >= 0; i--) {
    const minutes = list[i].duration_minutes || 0;
    const from = to - minutes;
    // Corrections and older sessions may not add up: then show only the time
    if (from < 0) break;
    if (minutes) result[i] = { unit, from, to, pages: 0 };
    to = from;
  }
  return result;
}

/**
 * @param {LogEntry[]} entries - Sorted by date
 * @returns {{date: string, entries: LogEntry[]}[]}
 */
export function groupByDay(entries) {
  const days = [];
  for (const entry of entries) {
    const last = days[days.length - 1];
    if (last?.date === entry.date) last.entries.push(entry);
    else days.push({ date: entry.date, entries: [entry] });
  }
  return days;
}

/**
 * Last read first. Books without sessions come last, in the order given.
 * @param {Object[]} books
 * @param {Object[]} sessions
 */
export function sortByLastRead(books, sessions) {
  const latest = new Map();
  for (const session of sessions) {
    const seen = latest.get(session.book_id);
    if (!seen || byTime(session, seen) > 0) latest.set(session.book_id, session);
  }
  return [...books].sort((a, b) => {
    const [x, y] = [latest.get(a.id), latest.get(b.id)];
    if (x && y) return byTime(y, x);
    return x ? -1 : y ? 1 : 0;
  });
}
