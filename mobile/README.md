# Bokbad for iPhone

Native app for Bokbad, built with Expo (SDK 58). It uses the same PHP API and the same users as the web app. The code also runs on Android, but that is not tested yet.

## In this version
- Log in with username and password
- Front page: the three books you read last, and your sessions day by day
- All books: read, reading, want to read
- Log paper books (page), e-books (percent) and audiobooks (time), with a reading timer
- Mark a book as finished, or start one from the want-to-read list

Not here yet: adding books, book page, correcting a session, statistics, logging without network, passkey.

## Try it on a phone
You need Node 22 and the free Expo Go app.

```bash
cd mobile
npm install
npx expo start
```

Scan the QR code with the phone camera. The phone and the computer must be on the same network. The app talks to https://bok.lektorodd.no, so what you log is real.

To use another server: `EXPO_PUBLIC_API_URL=http://192.168.1.10:8000/api npx expo start`

## Tests
```bash
npm test
npm run typecheck
```

## How it works
- `src/lib/reading.ts`: all calculations (pages per session, positions, sorting), without React
- `src/lib/api.ts`: the API. The session cookie is kept by the system, and the CSRF token comes from `auth/check.php`
- `src/state/library.tsx`: signed-in user, books and sessions, with a local copy that is shown while the server answers
- `src/state/timer.ts`: one timer per book. Only the start time is stored

E-book sessions store the page that matches the percentage in `pages_read`. Sessions logged in the web app have 0 there, so the app shows only the time for those.
