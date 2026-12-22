export type Format = 'paper' | 'ebook' | 'audiobook';
export type Status = 'want-to-read' | 'up-next' | 'reading' | 'read';

/** A book as the Bokbad API returns it. */
export type Book = {
  id: number;
  name: string;
  authors: string[];
  cover_image: string | null;
  status: Status;
  format: Format;
  total_pages: number | null;
  current_page: number;
  total_duration_min: number | null;
  current_duration_min: number;
  current_percentage: number;
  finish_date: string | null;
  finish_date_precision: 'day' | 'month' | 'year' | null;
  updated_at: string;
};

/**
 * A reading session as the API returns it.
 * `pages_read` is the page the reader reached, not a count. For e-books the app
 * stores the page that matches the percentage; sessions from the web app have 0.
 * `duration_minutes` is the time read, or for audiobooks the time listened.
 */
export type Session = {
  id: number;
  book_id: number;
  session_date: string;
  pages_read: number;
  duration_minutes: number | null;
  notes: string | null;
};

export type User = {
  id: number;
  username: string;
  must_change_password?: boolean;
};
