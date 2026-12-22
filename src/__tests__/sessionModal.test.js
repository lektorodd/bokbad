import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';

vi.mock('../i18n.js', () => ({ t: (key) => key, getLocale: () => 'no' }));
vi.mock('../components/toast.js', () => ({ showToast: vi.fn() }));
vi.mock('../api.js', () => ({ default: { createReadingSession: vi.fn() } }));

import API from '../api.js';
import BookManager from '../bookManager.js';
import {
  dismissSessionModal,
  getTimerDraft,
  handleSessionSubmit,
  openSessionModal,
  startReadingTimer,
  stopReadingTimer
} from '../modals/sessionModal.js';

const html = readFileSync('index.html', 'utf8');
const duration = () => document.getElementById('session-duration').value;
const submit = () => handleSessionSubmit({ preventDefault() {} }, { renderHome: vi.fn() });

function readFor(bookId, minutes) {
  openSessionModal(bookId);
  startReadingTimer();
  vi.advanceTimersByTime(minutes * 60000);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 22, 0, 30));
  localStorage.clear();
  document.documentElement.innerHTML = html.replace(/<script[\s\S]*?<\/script>/g, '');
  const book = { authors: [], format: 'paper', total_pages: 200, status: 'reading' };
  BookManager.books = [
    { ...book, id: 1, name: 'Sult', current_page: 40 },
    { ...book, id: 2, name: 'Pan', current_page: 10 }
  ];
});

afterEach(() => {
  stopReadingTimer();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('reading timer', () => {
  it('keeps the time when the form is closed after stopping', () => {
    readFor(1, 25);
    stopReadingTimer();
    expect(duration()).toBe('25');
    dismissSessionModal();

    openSessionModal(1);
    expect(duration()).toBe('25');
  });

  it('continues from the kept time when started again', () => {
    readFor(1, 25);
    stopReadingTimer();
    dismissSessionModal();
    readFor(1, 10);
    stopReadingTimer();
    expect(duration()).toBe('35');
  });

  it('drops the time when the user empties the field before closing', () => {
    readFor(1, 25);
    stopReadingTimer();
    document.getElementById('session-duration').value = '';
    dismissSessionModal();
    expect(getTimerDraft(1)).toBe(0);
  });

  it('keeps the time for the first book when a timer starts for another', () => {
    readFor(1, 25);
    readFor(2, 5);
    stopReadingTimer();
    expect(getTimerDraft(1)).toBe(25);
    expect(getTimerDraft(2)).toBe(5);
  });

  it('clears the kept time only when the session is saved', async () => {
    readFor(1, 25);
    stopReadingTimer();
    document.getElementById('session-pages').value = '60';

    API.createReadingSession.mockResolvedValue({ success: false, error: 'nope' });
    await submit();
    expect(getTimerDraft(1)).toBe(25);

    API.createReadingSession.mockResolvedValue({ success: true, current_page: 60 });
    await submit();
    expect(getTimerDraft(1)).toBe(0);
  });
});

describe('session form', () => {
  it('uses the local date just after midnight', () => {
    openSessionModal(1);
    expect(document.getElementById('session-date').value).toBe('2026-12-22');
  });

  it('marks the book as read locally when the server does', async () => {
    openSessionModal(1);
    document.getElementById('session-pages').value = '200';
    API.createReadingSession.mockResolvedValue({
      success: true,
      current_page: 200,
      status_updated: 'read',
      finish_date: '2026-12-22'
    });
    await submit();
    expect(BookManager.getBook(1)).toMatchObject({ status: 'read', finish_date: '2026-12-22' });
  });
});
