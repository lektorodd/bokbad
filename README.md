# Bokbad - Book Tracking App ![Version](https://img.shields.io/badge/version-1.21.1-blue.svg)

A self-hosted, mobile-first web app for tracking your reading life. Keep a personal library of books you've read, are reading, or want to read — log reading sessions, set yearly goals, track streaks, and visualize your progress with charts and statistics. Supports paper books, e-books, and audiobooks with format-specific progress tracking, ISBN barcode scanning, and multi-language support (English & Norwegian).

Built as a lightweight PWA that works great from your phone's home screen — perfect for families or small groups who want a private, ad-free alternative to Goodreads.

The iPhone app lives in [`mobile/`](mobile/README.md).

## Development Setup

### Prerequisites
- PHP 7.4+ with MySQL support
- MySQL database
- Node.js 16+ and npm
- Web server (Apache/Nginx) or PHP built-in server

### Installation

1. **Clone and install dependencies:**
```bash
git clone https://github.com/lektorodd/bokbad.git
cd bokbad
npm install
```

2. **Set up database:**
```bash
# Create MySQL database
mysql -u root -p
CREATE DATABASE bokbad CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
exit;

# Import schema
mysql -u root -p bokbad < database/schema.sql

# Create the test user (development only)
mysql -u root -p bokbad < database/seed.sql
```

3. **Configure API:**
Copy `api/config/config.example.php` to `api/config/config.php` and update:
- Database credentials (DB_USER, DB_PASS)
- Upload directory paths if needed

4. **Create upload directory:**
```bash
mkdir -p uploads/covers
chmod 755 uploads/covers
```

5. **Start development servers:**

Terminal 1 - Frontend (Vite):
```bash
npm run dev
```

Terminal 2 - Backend (PHP):
```bash
php -S localhost:8000
```

6. **Configure proxy (if needed):**
If running frontend and backend on different ports, update `vite.config.js` to proxy API requests.

### Default Login
- Username: `testesen`
- Password: `password`

**IMPORTANT:** Change the default password in production!

## Project Structure

```
bokbad/
├── api/                    # PHP backend
│   ├── auth/              # Authentication endpoints
│   ├── passkey/           # Shared passkey code, copied unchanged from the admin repo
│   ├── books/             # Book CRUD endpoints
│   ├── upload/            # Image upload handler
│   ├── metadata/          # ISBN lookup
│   ├── stats/             # Dashboard statistics
│   ├── config/            # Configuration files
│   └── utils/             # Helper functions
├── database/              # Database schema
├── src/                   # Frontend source
│   ├── main.js           # Main app logic
│   ├── api.js            # API client
│   ├── auth.js           # Authentication
│   ├── bookManager.js    # Book management
│   └── style.css         # Styles
├── uploads/               # User uploads
│   └── covers/           # Book covers
├── public/                # Static assets
└── index.html            # Main HTML

```

## Features

- ✅ User authentication, with password or passkey
- ✅ Multi-user support with admin panel
- ✅ Add/edit/delete books
- ✅ Multiple authors support
- ✅ Cover image upload from camera/gallery
- ✅ Genre and topic categorization
- ✅ Three book formats (paper, e-book, audiobook) with format-specific progress
- ✅ Four reading statuses (Want to Read, Up Next, Reading, Read)
- ✅ Start and finish dates
- ✅ Thoughts/key takeaways notes (Markdown support)
- ✅ ISBN metadata lookup (Google Books + Open Library)
- ✅ ISBN barcode scanning
- ✅ Cover reuse from library (ISBN + title-match lookup)
- ✅ Search, filter, and sort books
- ✅ Dashboard with statistics and charts
- ✅ Reading sessions / habit tracking
- ✅ Reading streaks
- ✅ Reading goals (yearly books & pages)
- ✅ Series tracking
- ✅ Activity calendar
- ✅ Export/import data (backup & restore)
- ✅ Dark mode
- ✅ Multi-language support (English & Norwegian)
- ✅ Mobile-first responsive design
- ✅ PWA support
- ✅ Pull-to-refresh & swipe gestures

## Deployment

**Updating lektorodd.no** (on the Mac): `npm run deploy` tests, builds and uploads `dist/` and `api/` over SFTP. It never touches `config.php`, logs or uploads. `npm run deploy -- --sjekk` only tries the login and the folder. The SFTP password is in the Mac keychain, see `scripts/deploy.sh`. Run new `database/migration_*.sql` files first, see the changelog.

**First install, or another host:**

1. **Build frontend:**
```bash
npm run build
```

2. **Upload files:**
- Upload `dist/` contents to web root
- Upload `api/` directory
- Upload `database/` directory
- Create `uploads/covers/` directory (writable)

3. **Configure database:**
- Create a MySQL database on your hosting provider
- Import `database/schema.sql`
- Copy `api/config/config.example.php` to `api/config/config.php` and fill in your credentials

4. **Set permissions:**
- Ensure `uploads/covers/` is writable (755 or 777)

5. **Test:**
- Visit your domain
- Log in with default credentials
- Change password immediately!

## Security Notes

- The debug endpoint (`/api/debug/check_db.php`) is disabled by default and only works when `BOKBAD_DEBUG_ENDPOINT=1` is explicitly set.
- Migration scripts in `api/migrations/` are CLI-only and should not be executed via browser.
- Service worker caching now excludes `/api/*` responses to avoid offline reuse of private authenticated data.
- If you enable feedback, ensure your database is updated with the latest `database/schema.sql` so `platform_feedback` exists.

## API Endpoints

### Authentication
- `POST /api/auth/login.php` - Login
- `POST /api/auth/logout.php` - Logout
- `GET /api/auth/check.php` - Check auth status
- `POST /api/auth/passkey.php` - Sign in with or create a passkey

### Books
- `GET /api/books/index.php` - Get all books (with filters)
- `POST /api/books/index.php` - Create book
- `PUT /api/books/index.php` - Update book
- `DELETE /api/books/index.php?id={id}` - Delete book

### Upload
- `POST /api/upload/cover.php` - Upload cover image

### Metadata
- `GET /api/metadata/isbn.php?isbn={isbn}` - Fetch book metadata (checks local DB first)

### Book Lookup
- `GET /api/books/lookup.php?name={name}` - Find existing book by title (for cover reuse)

### Statistics
- `GET /api/stats/summary.php` - Get summary stats
- `GET /api/stats/yearly.php?year={year}` - Get yearly stats

## Troubleshooting

### CORS Issues
If you see CORS errors, ensure `api/config/config.php` has correct CORS headers for your domain.

### Upload Failures
- Check `uploads/covers/` directory exists and is writable
- Verify `MAX_UPLOAD_SIZE` in `config.php`
- Check PHP `upload_max_filesize` and `post_max_size` settings

### Database Connection
- Verify credentials in `api/config/config.php`
- Ensure MySQL is running
- Check database exists and schema is imported

### Session Issues
- Ensure PHP sessions are enabled
- Check session directory is writable

## Future Enhancements

- [ ] Social features
- [ ] Goodreads import

## License

Private project for personal use.
