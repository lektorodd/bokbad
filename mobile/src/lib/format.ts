import type { Format } from './types.ts';

const DAYS = ['Sundag', 'Måndag', 'Tysdag', 'Onsdag', 'Torsdag', 'Fredag', 'Laurdag'];
const MONTHS = [
  'januar', 'februar', 'mars', 'april', 'mai', 'juni',
  'juli', 'august', 'september', 'oktober', 'november', 'desember',
];
const MONTHS_SHORT = [
  'jan.', 'feb.', 'mars', 'april', 'mai', 'juni', 'juli', 'aug.', 'sep.', 'okt.', 'nov.', 'des.',
];

export const FORMAT_NAMES: Record<Format, string> = {
  paper: 'Papirbok',
  ebook: 'E-bok',
  audiobook: 'Lydbok',
};

/** YYYY-MM-DD in the phone's own time zone. */
export function toDateString(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Midday, so that daylight saving never moves the date. */
export function parseDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

export function daysAgo(value: string, now: Date): number {
  const today = parseDate(toDateString(now));
  return Math.round((today.getTime() - parseDate(value).getTime()) / 86400000);
}

export function dateDaysAgo(days: number, now: Date): string {
  return toDateString(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, 12));
}

/** "I dag", "I går", "Måndag 21." this month, otherwise "Fredag 28. november". */
export function formatDay(value: string, now: Date): string {
  const ago = daysAgo(value, now);
  if (ago === 0) return 'I dag';
  if (ago === 1) return 'I går';
  const date = parseDate(value);
  const day = `${DAYS[date.getDay()]} ${date.getDate()}.`;
  if (date.getFullYear() !== now.getFullYear()) {
    return `${day} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
  }
  return date.getMonth() === now.getMonth() ? day : `${day} ${MONTHS[date.getMonth()]}`;
}

export function formatShortDate(value: string, precision: string | null): string {
  const date = parseDate(value);
  if (precision === 'year') return '';
  const month = MONTHS_SHORT[date.getMonth()];
  return precision === 'month' ? month : `${date.getDate()}. ${month}`;
}

export function monthName(date: Date): string {
  const name = MONTHS[date.getMonth()];
  return name[0].toUpperCase() + name.slice(1);
}

/** "5 t 40 min", "40 min" */
export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} t ${minutes % 60} min` : `${minutes} min`;
}

/** "5 t 40", for tight places */
export function formatMinutesShort(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} t ${minutes % 60}` : `${minutes} min`;
}

export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** The API stores book titles HTML-escaped. */
export function decodeEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, '&');
}
