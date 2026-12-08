# SnapLink — URL Shortener & Click Analytics Tracker

A full-stack URL shortener (mini Bitly) built with **React.js**, **Node.js / Express**, **`nanoid`**, and **PostgreSQL** (with zero-config local **SQLite** fallback via Node's built-in `node:sqlite`).

## Features

- **Shorten URLs (`POST /shorten`)**: Generates a 7-character short ID via `nanoid` (or accepts a custom slug), validates `http://` / `https://` URLs, and returns the short URL.
- **Click Tracking & Redirect (`GET /:code`)**: Atomically increments the link's click count, records a timestamped click event for daily analytics, and issues a `302` redirect to the destination URL.
- **RESTful CRUD & Analytics (`/api/links`)**:
  - `GET /api/links` — List all shortened links + overall analytics (`totalLinks`, `totalClicks`, `topLinks`, `dailyClicks`)
  - `GET /api/links/:code` — Per-link 14-day click breakdown and recent click events
  - `PATCH /api/links/:code` — Edit destination URL or label
  - `DELETE /api/links/:code` — Delete a link
- **React Dashboard**:
  - Paste a long URL (plus optional custom slug and label) and copy the short link in one click
  - Searchable list of created links with live click counters, inline edit, and delete
  - Interactive bar chart comparing clicks across links, 7-day overall trend, and 14-day per-link trend

## Quick Start

1. **Install dependencies** (already installed if set up via assistant):
   ```bash
   npm run install:all
   ```

2. **Run in development mode** (in two terminals):
   ```bash
   # Terminal 1 — Express backend (http://localhost:3001)
   npm run dev:server

   # Terminal 2 — React frontend (http://localhost:5173)
   npm run dev:client
   ```

3. **Or build & serve as a single app**:
   ```bash
   npm run build
   npm start
   ```
   Then open `http://localhost:3001`.

## Using PostgreSQL (Optional)

By default, the server uses Node's built-in `node:sqlite` database at `server/data/links.db` so it runs with zero external setup. To use PostgreSQL instead:

1. Create a database and optionally run `server/schema.sql` (the server also auto-creates tables on startup).
2. Set `DATABASE_URL` in `server/.env` (see `server/.env.example`):
   ```env
   DATABASE_URL=postgres://postgres:postgres@localhost:5432/url_shortener
   ```

## Tests

```bash
npm test
```
