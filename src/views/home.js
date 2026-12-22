import API from '../api.js';
import BookManager from '../bookManager.js';
import { t } from '../i18n.js';
import { showToast } from '../components/toast.js';
import { escapeHtml, escapeAttribute, sanitizeImageUrl } from '../utils/escapeHtml.js';
import {
  formatDayHeading,
  formatDuration,
  formatMonth,
  toLocalDateString
} from '../utils/format.js';
import { groupByDay, sortByLastRead, toLogEntries } from '../utils/readingLog.js';

/**
 * Get localized genre label
 * @param {string} key
 * @returns {string}
 */
export function getGenreLabel(key) {
  const label = t(`genres.${key}`);
  return label && label !== `genres.${key}` ? label : key;
}

const BOOKS_SHOWN = 3;
const DAYS_PER_PAGE = 14;

const FORMAT_ICONS = {
  paper: '<path d="M4 19V5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 1-2-2zM4 19a2 2 0 0 1 2-2h13"/>',
  ebook: '<rect x="6" y="3" width="12" height="18" rx="2"/><path d="M11 18h2"/>',
  audiobook:
    '<path d="M5 14v-2a7 7 0 0 1 14 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>'
};

let sessions = [];
let daysShown = DAYS_PER_PAGE;
let latestRequest = 0;

/**
 * Render the home view: books in progress with a log button, and the sessions day by day.
 * Shows what we already have at once, then fetches the sessions again.
 * @param {Object} callbacks
 * @param {Function} callbacks.openDetailModal
 * @param {Function} callbacks.openSessionModal
 * @param {Function} callbacks.showLibrary
 */
export async function renderHome(callbacks) {
  renderReadingNow(callbacks);
  renderSessions(callbacks);

  const request = ++latestRequest;
  try {
    const result = await API.getAllReadingSessions();
    if (!result.success || request !== latestRequest) return;
    sessions = result.sessions;
    renderReadingNow(callbacks);
    renderSessions(callbacks);
  } catch (error) {
    console.error('Failed to load reading sessions:', error);
  }
}

function renderReadingNow(callbacks) {
  const books = sortByLastRead(BookManager.getBooksByStatus('reading'), sessions);
  const container = document.getElementById('home-books');
  container.innerHTML = books.length
    ? books.slice(0, BOOKS_SHOWN).map(createBookCard).join('')
    : `<p class="home-empty">${t('home.emptyReading')}</p>`;
  container.querySelectorAll('.home-card-open').forEach((el) => {
    el.addEventListener('click', () => callbacks.openDetailModal(parseInt(el.dataset.bookId)));
  });
  container.querySelectorAll('.home-card-log').forEach((el) => {
    el.addEventListener('click', () => callbacks.openSessionModal(parseInt(el.dataset.bookId)));
  });

  // With nothing in progress, the way on is to pick a book from the library
  const showAll = document.getElementById('home-show-all');
  const hasMore = books.length > BOOKS_SHOWN;
  const canPick = !books.length && BookManager.books.length > 0;
  showAll.classList.toggle('hidden', !hasMore && !canPick);
  showAll.textContent = hasMore ? t('home.showAll', { count: books.length }) : t('home.findBook');
  showAll.onclick = () => callbacks.showLibrary(hasMore ? { status: 'reading' } : {});
}

function createBookCard(book) {
  const safeCover = sanitizeImageUrl(book.cover_image);
  const cover = safeCover
    ? `<img src="${escapeAttribute(safeCover)}" alt="" class="home-card-cover" />`
    : '<span class="home-card-cover"></span>';
  const { now, of } = progressText(book);
  return `
    <div class="home-card">
      <button class="home-card-open" data-book-id="${book.id}">
        ${cover}
        <span class="home-card-info">
          <span class="home-card-name"><span>${escapeHtml(book.name)}</span>${formatIcon(book, 18)}</span>
          <span class="home-card-progress"><strong>${now}</strong> ${of}</span>
          <span class="home-card-track"><span style="width: ${BookManager.getProgressPercent(book)}%"></span></span>
        </span>
      </button>
      <button class="home-card-log" data-book-id="${book.id}" aria-label="${escapeAttribute(`${t('home.log')} ${book.name}`)}">${t('home.log')}</button>
    </div>
  `;
}

function formatIcon(book, size) {
  const format = FORMAT_ICONS[book.format] ? book.format : 'paper';
  return `<svg class="home-format" role="img" aria-label="${t(`home.${format}`)}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${FORMAT_ICONS[format]}</svg>`;
}

function progressText(book) {
  const of = (total) => (total ? t('home.of', { total }) : '');
  if (book.format === 'audiobook') {
    return {
      now: formatDuration(book.current_duration_min),
      of: of(book.total_duration_min && formatDuration(book.total_duration_min))
    };
  }
  if (book.format === 'ebook') {
    return {
      now: `${Math.round(book.current_percentage || 0)} %`,
      of: of(book.total_pages && t('home.pages', { count: book.total_pages }))
    };
  }
  return { now: t('home.page', { page: book.current_page || 0 }), of: of(book.total_pages) };
}

function renderSessions(callbacks) {
  const today = toLocalDateString();
  const entries = toLogEntries(BookManager.books, sessions);
  const thisMonth = entries.filter((e) => e.date.startsWith(today.slice(0, 7)));
  const days = groupByDay(entries);

  document.getElementById('home-month').textContent = formatMonth(today);
  document.getElementById('home-month-sum').textContent = summaryText(thisMonth);

  const container = document.getElementById('home-sessions');
  container.innerHTML =
    (thisMonth.length ? '' : `<p class="home-empty">${t('home.emptyMonth')}</p>`) +
    days
      .slice(0, daysShown)
      .map(
        (day) =>
          `<h3 class="home-day">${formatDayHeading(day.date)}</h3>${day.entries.map(createEntryRow).join('')}`
      )
      .join('');
  container.querySelectorAll('.home-entry').forEach((el) => {
    el.addEventListener('click', () => callbacks.openDetailModal(parseInt(el.dataset.bookId)));
  });

  const more = document.getElementById('home-more-days');
  more.classList.toggle('hidden', days.length <= daysShown);
  more.onclick = () => {
    daysShown += DAYS_PER_PAGE;
    renderSessions(callbacks);
  };
}

function createEntryRow({ book, unit, from, to, pages, minutes }) {
  const show = (value) => (unit === 'minutes' ? formatDuration(value) : value);
  let range = '';
  if (to !== null) {
    const key = from === null ? 'home.rangeTo' : 'home.range';
    range = t(key, { from: show(from), to: show(to) });
    if (unit === 'percent') range += ' %';
    if (unit === 'pages') range = `${t('home.pageWord')} ${range}`;
  }
  return `
    <button class="home-entry" data-book-id="${book.id}">
      ${formatIcon(book, 20)}
      <span class="home-entry-book"><span class="home-entry-name">${escapeHtml(book.name)}</span><span class="home-entry-range">${range}</span></span>
      <strong>${pages ? t('home.pagesShort', { count: pages }) : ''}</strong>
      <span class="home-entry-time">${minutes ? formatDuration(minutes) : ''}</span>
    </button>
  `;
}

function summaryText(entries) {
  const pages = entries.reduce((sum, e) => sum + e.pages, 0);
  const minutes = entries.reduce((sum, e) => sum + e.minutes, 0);
  const parts = [];
  if (pages) parts.push(t('home.pages', { count: pages }));
  if (minutes) parts.push(formatDuration(minutes));
  return parts.join(', ');
}

/**
 * Render the streak and the reading goal at the top of the dashboard
 * @param {Object} callbacks
 * @param {Function} callbacks.openActivityCalendar
 */
export function renderGoals(callbacks) {
  renderStreakTracker(callbacks);
  loadGoalWidget();
}

// Streak tracker
async function renderStreakTracker(callbacks) {
  const container = document.getElementById('streak-tracker');
  if (!container) return;

  try {
    const result = await API.getStreakData(10);
    if (!result.success) {
      container.innerHTML = '';
      return;
    }

    const { days, streak } = result;
    const showFlame = streak >= 3;

    let dotsHtml = days
      .map((day, i) => {
        const isToday = i === days.length - 1;
        const classes = ['streak-dot'];
        if (day.read) classes.push('active');
        if (isToday) classes.push('today');
        // Show weekday initial
        const date = new Date(day.date + 'T12:00:00');
        const dayLabel = date.toLocaleDateString('en', { weekday: 'narrow' });
        return `<div class="${classes.join(' ')}" title="${day.date}"><span class="streak-day-label">${dayLabel}</span></div>`;
      })
      .join('');

    const flameHtml = showFlame ? '<span class="streak-flame">🔥</span>' : '';
    const streakText =
      streak > 0
        ? `<span class="streak-count">${t('home.dayStreak', { count: streak })} ${flameHtml}</span>`
        : '<span class="streak-count streak-count-zero">' + t('home.startStreak') + '</span>';

    container.innerHTML = `
      <div class="streak-dots" style="cursor:pointer" id="streak-dots-tap">${dotsHtml}</div>
      ${streakText}
    `;
    // Make tappable to open calendar
    container
      .querySelector('#streak-dots-tap')
      ?.addEventListener('click', () => callbacks.openActivityCalendar());
  } catch (error) {
    console.error('Failed to load streak data:', error);
    container.innerHTML = '';
  }
}

/** Load and render the reading goal widget */
export async function loadGoalWidget() {
  try {
    const year = new Date().getFullYear();
    const result = await API.getGoal(year);
    if (!result.success) return;

    const goalEl = document.getElementById('goal-widget');
    const countEl = document.getElementById('goal-count');
    const targetEl = document.getElementById('goal-target');
    const labelEl = document.getElementById('goal-label');
    const progressEl = document.getElementById('goal-ring-progress');
    const barFillEl = document.getElementById('goal-bar-fill');

    const booksRead = result.progress?.booksRead || 0;
    const targetBooks = result.goal?.targetBooks;

    // Store for tap-to-show
    goalEl._booksReadList = result.progress?.booksReadList || [];

    const circumference = 97.4; // 2 × π × 15.5
    countEl.textContent = booksRead;

    if (targetBooks) {
      targetEl.textContent = t('home.booksOf', { read: booksRead, target: targetBooks });
      const pct = Math.min(booksRead / targetBooks, 1);
      progressEl.style.strokeDashoffset = circumference * (1 - pct);
      if (barFillEl) barFillEl.style.width = `${Math.round(pct * 100)}%`;
      labelEl.textContent = pct >= 1 ? t('home.goalReached') : t('home.readingGoal', { year });
    } else {
      targetEl.textContent = t('home.goalTap');
      progressEl.style.strokeDashoffset = circumference;
      if (barFillEl) barFillEl.style.width = '0%';
      labelEl.textContent = t('home.goalSet');
    }
    goalEl.classList.remove('hidden');
  } catch (e) {
    console.error('Failed to load goal:', e);
  }
}

/**
 * Show list of books read this year as a toast
 */
export function showBooksReadList() {
  const goalEl = document.getElementById('goal-widget');
  const books = goalEl._booksReadList || [];
  if (books.length === 0) {
    showToast('No books finished this year yet');
    return;
  }
  const list = books
    .map(
      (b) =>
        `<div style="padding:2px 0">📖 ${escapeHtml(b.name)} <small style="opacity:.6">${escapeHtml(b.finish_date || '')}</small></div>`
    )
    .join('');
  showToast(`<strong>Books read in ${new Date().getFullYear()}:</strong>${list}`, 'info', 6000, {
    allowHtml: true
  });
}
