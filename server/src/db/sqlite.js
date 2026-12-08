import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

function mapLinkRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    code: row.code,
    longUrl: row.long_url,
    title: row.title ?? null,
    clicks: Number(row.clicks ?? 0),
    lastClickedAt: row.last_clicked_at ?? null,
    createdAt: row.created_at,
  };
}

function buildRecentDateBuckets(days) {
  const buckets = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    buckets.push(d.toISOString().slice(0, 10));
  }
  return buckets;
}

export function createSqliteStore(dbPath) {
  let db;

  return {
    driver: 'sqlite',

    async init() {
      if (dbPath !== ':memory:') {
        fs.mkdirSync(path.dirname(dbPath), { recursive: true });
      }
      db = new DatabaseSync(dbPath);
      db.exec('PRAGMA foreign_keys = ON;');
      db.exec(`
        CREATE TABLE IF NOT EXISTS links (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          code TEXT UNIQUE NOT NULL,
          long_url TEXT NOT NULL,
          title TEXT,
          clicks INTEGER NOT NULL DEFAULT 0,
          last_clicked_at TEXT,
          created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        );

        CREATE TABLE IF NOT EXISTS click_events (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          link_code TEXT NOT NULL REFERENCES links(code) ON DELETE CASCADE,
          referrer TEXT,
          user_agent TEXT,
          clicked_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        );

        CREATE INDEX IF NOT EXISTS idx_links_created_at ON links(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_click_events_code_date ON click_events(link_code, clicked_at DESC);
      `);
    },

    async createLink({ code, longUrl, title = null }) {
      const stmt = db.prepare(`
        INSERT INTO links (code, long_url, title)
        VALUES (?, ?, ?)
        RETURNING id, code, long_url, title, clicks, last_clicked_at, created_at
      `);
      const row = stmt.get(code, longUrl, title);
      return mapLinkRow(row);
    },

    async listLinks({ search = '' } = {}) {
      const term = search.trim();
      if (!term) {
        const rows = db
          .prepare(`
            SELECT id, code, long_url, title, clicks, last_clicked_at, created_at
            FROM links
            ORDER BY created_at DESC, id DESC
          `)
          .all();
        return rows.map(mapLinkRow);
      }

      const like = `%${term}%`;
      const rows = db
        .prepare(`
          SELECT id, code, long_url, title, clicks, last_clicked_at, created_at
          FROM links
          WHERE code LIKE ? OR long_url LIKE ? OR COALESCE(title, '') LIKE ?
          ORDER BY created_at DESC, id DESC
        `)
        .all(like, like, like);
      return rows.map(mapLinkRow);
    },

    async getLinkByCode(code) {
      const row = db
        .prepare(`
          SELECT id, code, long_url, title, clicks, last_clicked_at, created_at
          FROM links
          WHERE code = ?
        `)
        .get(code);
      return mapLinkRow(row);
    },

    async recordClick(code, { referrer = null, userAgent = null } = {}) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const updated = db
          .prepare(`
            UPDATE links
            SET clicks = clicks + 1,
                last_clicked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
            WHERE code = ?
            RETURNING id, code, long_url, title, clicks, last_clicked_at, created_at
          `)
          .get(code);

        if (!updated) {
          db.exec('ROLLBACK');
          return null;
        }

        db.prepare(`
          INSERT INTO click_events (link_code, referrer, user_agent)
          VALUES (?, ?, ?)
        `).run(code, referrer, userAgent);

        db.exec('COMMIT');
        return mapLinkRow(updated);
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },

    async updateLink(code, { longUrl, title }) {
      const existing = await this.getLinkByCode(code);
      if (!existing) return null;

      const nextUrl = longUrl ?? existing.longUrl;
      const nextTitle = title !== undefined ? title : existing.title;

      const updated = db
        .prepare(`
          UPDATE links
          SET long_url = ?, title = ?
          WHERE code = ?
          RETURNING id, code, long_url, title, clicks, last_clicked_at, created_at
        `)
        .get(nextUrl, nextTitle, code);

      return mapLinkRow(updated);
    },

    async deleteLink(code) {
      const result = db.prepare('DELETE FROM links WHERE code = ?').run(code);
      return result.changes > 0;
    },

    async getLinkAnalytics(code, days = 14) {
      const link = await this.getLinkByCode(code);
      if (!link) return null;

      const buckets = buildRecentDateBuckets(days);
      const startIso = `${buckets[0]}T00:00:00.000Z`;

      const rows = db
        .prepare(`
          SELECT substr(clicked_at, 1, 10) AS day, COUNT(*) AS count
          FROM click_events
          WHERE link_code = ? AND clicked_at >= ?
          GROUP BY day
        `)
        .all(code, startIso);

      const countByDay = new Map(rows.map((r) => [r.day, Number(r.count)]));
      const dailyClicks = buckets.map((date) => ({
        date,
        clicks: countByDay.get(date) ?? 0,
      }));

      const recentEvents = db
        .prepare(`
          SELECT id, referrer, user_agent AS userAgent, clicked_at AS clickedAt
          FROM click_events
          WHERE link_code = ?
          ORDER BY clicked_at DESC, id DESC
          LIMIT 20
        `)
        .all(code);

      return { link, dailyClicks, recentEvents };
    },

    async getOverallAnalytics(days = 7) {
      const totals = db
        .prepare(`
          SELECT COUNT(*) AS totalLinks, COALESCE(SUM(clicks), 0) AS totalClicks
          FROM links
        `)
        .get();

      const topLinks = db
        .prepare(`
          SELECT id, code, long_url, title, clicks, last_clicked_at, created_at
          FROM links
          ORDER BY clicks DESC, created_at DESC
          LIMIT 8
        `)
        .all()
        .map(mapLinkRow);

      const buckets = buildRecentDateBuckets(days);
      const startIso = `${buckets[0]}T00:00:00.000Z`;

      const rows = db
        .prepare(`
          SELECT substr(clicked_at, 1, 10) AS day, COUNT(*) AS count
          FROM click_events
          WHERE clicked_at >= ?
          GROUP BY day
        `)
        .all(startIso);

      const countByDay = new Map(rows.map((r) => [r.day, Number(r.count)]));
      const dailyClicks = buckets.map((date) => ({
        date,
        clicks: countByDay.get(date) ?? 0,
      }));

      return {
        totalLinks: Number(totals?.totalLinks ?? 0),
        totalClicks: Number(totals?.totalClicks ?? 0),
        topLinks,
        dailyClicks,
      };
    },

    async close() {
      if (db) {
        db.close();
        db = null;
      }
    },
  };
}
