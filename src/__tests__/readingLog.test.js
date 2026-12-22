import { describe, it, expect } from 'vitest';
import { groupByDay, sortByLastRead, toLogEntries } from '../utils/readingLog.js';

let nextId = 1;
const session = (book_id, session_date, pages_read, duration_minutes = null) => ({
  id: nextId++,
  book_id,
  session_date,
  pages_read,
  duration_minutes
});
const pick = ({ unit, from, to, pages }) => ({ unit, from, to, pages });

describe('toLogEntries', () => {
  it('counts pages as the difference between sessions, newest first', () => {
    const entries = toLogEntries(
      [{ id: 1, format: 'paper' }],
      [session(1, '2026-12-21', 141), session(1, '2026-12-20', 129)]
    );
    expect(entries.map(pick)).toEqual([
      { unit: 'pages', from: 129, to: 141, pages: 12 },
      { unit: 'pages', from: 0, to: 129, pages: 129 }
    ]);
  });

  it('shows e-books in percent, and leaves out what is unknown', () => {
    const entries = toLogEntries(
      [{ id: 1, format: 'ebook', total_pages: 310 }],
      [
        session(1, '2026-12-19', 0, 20),
        session(1, '2026-12-20', 118),
        session(1, '2026-12-21', 130)
      ]
    );
    expect(entries.map(pick)).toEqual([
      { unit: 'percent', from: 38, to: 42, pages: 12 },
      { unit: 'percent', from: null, to: 38, pages: 0 },
      { unit: 'percent', from: null, to: null, pages: 0 }
    ]);
  });

  it('works out audiobook positions, and stops when they do not add up', () => {
    const entries = toLogEntries(
      [{ id: 1, format: 'audiobook', current_duration_min: 300 }],
      [session(1, '2026-12-20', 0, 500), session(1, '2026-12-21', 0, 40)]
    );
    expect(entries.map(pick)).toEqual([
      { unit: 'minutes', from: 260, to: 300, pages: 0 },
      { unit: 'minutes', from: null, to: null, pages: 0 }
    ]);
  });

  it('ignores sessions for books it does not know', () => {
    expect(toLogEntries([], [session(9, '2026-12-20', 10)])).toEqual([]);
  });
});

describe('grouping and sorting', () => {
  it('groups by day', () => {
    const days = groupByDay([{ date: 'b' }, { date: 'b' }, { date: 'a' }]);
    expect(days.map((d) => [d.date, d.entries.length])).toEqual([
      ['b', 2],
      ['a', 1]
    ]);
  });

  it('puts the last read book first and unread books last', () => {
    const books = [{ id: 1 }, { id: 2 }, { id: 3 }];
    const sorted = sortByLastRead(books, [
      session(3, '2026-12-01', 5),
      session(2, '2026-12-20', 5)
    ]);
    expect(sorted.map((b) => b.id)).toEqual([2, 3, 1]);
  });
});
