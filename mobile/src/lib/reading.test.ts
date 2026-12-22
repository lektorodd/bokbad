import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dateDaysAgo, decodeEntities, formatDay, toDateString } from './format.ts';
import {
  gain, groupByLastRead, readingNow, sessionPayload, summary, toEntries,
} from './reading.ts';
import type { Book, Session } from './types.ts';

const book = (over: Partial<Book>): Book => ({
  id: 1, name: 'Sult', authors: [], cover_image: null, status: 'reading', format: 'paper',
  total_pages: 232, current_page: 141, total_duration_min: null, current_duration_min: 0,
  current_percentage: 0, finish_date: null, finish_date_precision: 'day',
  updated_at: '2026-12-01 10:00:00', ...over,
});
let nextId = 1;
const session = (over: Partial<Session>): Session => ({
  id: nextId++, book_id: 1, session_date: '2026-12-20', pages_read: 0,
  duration_minutes: null, notes: null, ...over,
});
const now = new Date(2026, 11, 22, 0, 30);

test('dates use local time and Norwegian names', () => {
  assert.equal(toDateString(now), '2026-12-22');
  assert.equal(dateDaysAgo(22, now), '2026-11-30');
  assert.equal(formatDay('2026-12-22', now), 'I dag');
  assert.equal(formatDay('2026-12-21', now), 'I går');
  assert.equal(formatDay('2026-12-20', now), 'Sundag 20.');
  assert.equal(formatDay('2026-11-28', now), 'Laurdag 28. november');
});

test('titles are decoded once', () => {
  assert.equal(decodeEntities('Bob&#039;s &amp; Co'), "Bob's & Co");
  assert.equal(decodeEntities('&amp;lt;'), '&lt;');
});

test('paper: pages are the difference between sessions, newest first', () => {
  const entries = toEntries([book({})], [
    session({ session_date: '2026-12-21', pages_read: 141, duration_minutes: 35 }),
    session({ session_date: '2026-12-20', pages_read: 129, duration_minutes: 28 }),
  ]);
  assert.deepEqual(entries.map((e) => [e.range, e.pages]), [
    ['side 129 til 141', 12],
    ['side 0 til 129', 129],
  ]);
  assert.equal(summary(entries), '141 sider, 1 time');
});

test('audiobook: positions are worked out from where the listener is now', () => {
  const audio = book({ format: 'audiobook', total_duration_min: 412, current_duration_min: 300 });
  const entries = toEntries([audio], [
    session({ session_date: '2026-12-19', duration_minutes: 500 }),
    session({ session_date: '2026-12-20', duration_minutes: 60 }),
    session({ session_date: '2026-12-21', duration_minutes: 40 }),
  ]);
  assert.deepEqual(entries.map((e) => e.range), ['4 t 20 til 5 t 0', '3 t 20 til 4 t 20', '']);
});

test('e-book: percent is shown and turned into pages', () => {
  const ebook = book({ format: 'ebook', total_pages: 310, current_percentage: 38 });
  assert.deepEqual(gain(ebook, 42), { amount: 12, unit: 'pages' });
  assert.deepEqual(gain({ ...ebook, total_pages: null }, 42), { amount: 4, unit: 'percent' });
  const entries = toEntries([ebook], [
    session({ session_date: '2026-12-19', duration_minutes: 20 }), // from the web app
    session({ session_date: '2026-12-20', pages_read: 118 }),
    session({ session_date: '2026-12-21', pages_read: 130 }),
  ]);
  assert.deepEqual(entries.map((e) => [e.range, e.pages]), [
    ['38 til 42 %', 12],
    ['til 38 %', 0],
    ['', 0],
  ]);
});

test('payload follows the format of the book', () => {
  const input = { to: 158, date: '2026-12-22', minutes: 25, notes: '  ' };
  assert.deepEqual(sessionPayload(book({}), input), {
    book_id: 1, session_date: '2026-12-22', notes: null, pages_read: 158, duration_minutes: 25,
  });
  assert.deepEqual(sessionPayload(book({ format: 'audiobook' }), { ...input, to: 340 }), {
    book_id: 1, session_date: '2026-12-22', notes: null, duration_minutes: 340,
  });
  assert.deepEqual(sessionPayload(book({ format: 'ebook', total_pages: 310 }), { ...input, to: 42 }), {
    book_id: 1, session_date: '2026-12-22', notes: null, percentage: 42, pages_read: 130,
    duration_minutes: 25,
  });
});

test('books in progress are sorted and grouped by last session', () => {
  const books = [1, 2, 3, 4].map((id) => book({ id }));
  books[3].status = 'read';
  const list = readingNow(books, [
    session({ book_id: 2, session_date: '2026-12-21' }),
    session({ book_id: 3, session_date: '2026-03-01' }),
    session({ book_id: 4, session_date: '2026-12-22' }),
  ]);
  assert.deepEqual(list.map((b) => b.book.id), [2, 3, 1]);
  assert.deepEqual(
    groupByLastRead(list, now).map((g) => [g.title, g.books.length]),
    [['Siste sju dagar', 1], ['Tidlegare i år', 1], ['Ikkje lesne i år', 1]]
  );
});
