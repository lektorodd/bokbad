import { t, getLocale } from '../i18n.js';

/**
 * Format a date string with the given precision level.
 * @param {string} dateStr - ISO date string (YYYY-MM-DD)
 * @param {'day'|'month'|'year'} [precision='day']
 * @returns {string}
 */
export function formatDate(dateStr, precision = 'day') {
  if (!dateStr) return '';
  try {
    const date = new Date(dateStr + 'T12:00:00');
    if (isNaN(date.getTime())) return dateStr;
    const locale = getLocale() === 'no' ? 'nb' : getLocale();
    if (precision === 'year') {
      return date.getFullYear().toString();
    }
    if (precision === 'month') {
      return new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric' }).format(date);
    }
    return new Intl.DateTimeFormat(locale, {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    }).format(date);
  } catch {
    return dateStr;
  }
}

/**
 * Format a date string as a relative time (e.g. "today", "yesterday", "3 days ago").
 * Falls back to formatDate() for dates older than 7 days.
 * @param {string} dateStr - ISO date string (YYYY-MM-DD)
 * @returns {string}
 */
export function formatDateRelative(dateStr) {
  if (!dateStr) return '';
  try {
    const date = new Date(dateStr + 'T12:00:00');
    if (isNaN(date.getTime())) return dateStr;
    // Noon to noon, so the time of day doesn't matter
    const today = new Date().setHours(12, 0, 0, 0);
    const diffDays = Math.round((today - date.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) return formatDate(dateStr);
    if (diffDays === 0) return t('time.today');
    if (diffDays === 1) return t('time.yesterday');
    if (diffDays <= 7) return t('time.daysAgo', { count: diffDays });
    return formatDate(dateStr);
  } catch {
    return dateStr;
  }
}

/**
 * Format a duration in minutes to a human-readable string (e.g. "2h 30m").
 * @param {number} totalMinutes
 * @returns {string}
 */
export function formatDuration(totalMinutes) {
  if (!totalMinutes) return `0${t('time.h')} 0${t('time.m')}`;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return h > 0 ? `${h}${t('time.h')} ${m}${t('time.m')}` : `${m}${t('time.m')}`;
}

/**
 * Format a date as YYYY-MM-DD in the user's own time zone.
 * (`toISOString()` uses UTC and gives yesterday's date just after midnight.)
 * @param {Date} [date]
 * @returns {string}
 */
export function toLocalDateString(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * Heading for a day: "I dag", "I går", "Mandag 21." this month, otherwise with month (and year).
 * @param {string} dateStr - ISO date string (YYYY-MM-DD)
 * @returns {string}
 */
export function formatDayHeading(dateStr) {
  const now = new Date();
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (dateStr === toLocalDateString(now)) return t('time.today');
  if (dateStr === toLocalDateString(yesterday)) return t('time.yesterday');

  const date = new Date(dateStr + 'T12:00:00');
  const locale = getLocale() === 'no' ? 'nb' : getLocale();
  const sameYear = date.getFullYear() === now.getFullYear();
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(date);
  const day = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: sameYear && date.getMonth() === now.getMonth() ? undefined : 'long',
    year: sameYear ? undefined : 'numeric',
  }).format(date);
  return `${capitalize(weekday)} ${day}`;
}

/**
 * Month name for a date, e.g. "Desember"
 * @param {string} dateStr - ISO date string (YYYY-MM-DD)
 * @returns {string}
 */
export function formatMonth(dateStr) {
  const locale = getLocale() === 'no' ? 'nb' : getLocale();
  const date = new Date(dateStr + 'T12:00:00');
  return capitalize(new Intl.DateTimeFormat(locale, { month: 'long' }).format(date));
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * The print page that matches how far an e-book is read, like " (p. 60/240)".
 * Empty when the page count is unknown.
 * @param {number} percent
 * @param {number|null} [totalPages]
 */
export function formatEquivalentPage(percent, totalPages) {
  return totalPages ? ` (p. ${Math.round((percent / 100) * totalPages)}/${totalPages})` : '';
}
