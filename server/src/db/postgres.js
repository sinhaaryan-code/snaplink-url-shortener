import pg from 'pg';

const { Pool } = pg;

function mapLinkRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    code: row.code,
    longUrl: row.long_url,
    title: row.title ?? null,
    clicks: Number(row.clicks ?? 0),
    lastClickedAt: row.last_clicked_at ? new Date(row.last_clicked_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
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

export function createPostgresStore(connectionString) {
  const pool = new Pool({ connectionString });

  return {
    driver: 'postgres',

    async init() {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS links (
          id SERIAL PRIMARY KEY,
          code VARCHAR(32) UNIQUE NOT NULL,
          long_url TEXT NOT NULL,
          title VARCHAR(255),
          clicks INTEGER NOT NULL DEFAULT 0,
          last_clicked_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS click_events (
          id SERIAL PRIMARY KEY,
          link_code VARCHAR(32) NOT NULL REFERENCES links(code) ON DELETE CASCADE,
          referrer TEXT,
          user_agent TEXT,
          clicked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_links_created_at ON links(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_click_events_code_date ON click_events(link_code, clicked_at DESC);
      `);
    },

    async createLink({ code, longUrl, title = null }) {
      const { rows } = await pool.query(
        `
        INSERT INTO links (code, long_url, title)
        VALUES ($1, $2, $3)
        RETURNING id, code, long_url, title, clicks, last_clicked_at, created_at
        `,
        [code, longUrl, title]
      );
      return mapLinkRow(rows[0]);
    },

    async listLinks({ search = '' } = {}) {
      const term = search.trim();
      if (!term) {
        const { rows } = await pool.query(`
          SELECT id, code, long_url, title, clicks, last_clicked_at, created_at
          FROM links
          ORDER BY created_at DESC, id DESC
        `);
        return rows.map(mapLinkRow);
      }

      const like = `%${term}%`;
      const { rows } = await pool.query(
        `
        SELECT id, code, long_url, title, clicks, last_clicked_at, created_at
        FROM links
        WHERE code ILIKE $1 OR long_url ILIKE $1 OR COALESCE(title, '') ILIKE $1
        ORDER BY created_at DESC, id DESC
        `,
        [like]
      );
      return rows.map(mapLinkRow);
    },

    async getLinkByCode(code) {
      const { rows } = await pool.query(
        `
        SELECT id, code, long_url, title, clicks, last_clicked_at, created_at
        FROM links
        WHERE code = $1
        `,
        [code]
      );
      return mapLinkRow(rows[0]);
    },

    async recordClick(code, { referrer = null, userAgent = null } = {}) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rows } = await client.query(
          `
          UPDATE links
          SET clicks = clicks + 1,
              last_clicked_at = NOW()
          WHERE code = $1
          RETURNING id, code, long_url, title, clicks, last_clicked_at, created_at
          `,
          [code]
        );

        if (!rows[0]) {
          await client.query('ROLLBACK');
          return null;
        }

        await client.query(
          `
          INSERT INTO click_events (link_code, referrer, user_agent)
          VALUES ($1, $2, $3)
          `,
          [code, referrer, userAgent]
        );

        await client.query('COMMIT');
        return mapLinkRow(rows[0]);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },

    async updateLink(code, { longUrl, title }) {
      const existing = await this.getLinkByCode(code);
      if (!existing) return null;

      const nextUrl = longUrl ?? existing.longUrl;
      const nextTitle = title !== undefined ? title : existing.title;

      const { rows } = await pool.query(
        `
        UPDATE links
        SET long_url = $1, title = $2
        WHERE code = $3
        RETURNING id, code, long_url, title, clicks, last_clicked_at, created_at
        `,
        [nextUrl, nextTitle, code]
      );
      return mapLinkRow(rows[0]);
    },

    async deleteLink(code) {
      const result = await pool.query('DELETE FROM links WHERE code = $1', [code]);
      return result.rowCount > 0;
    },

    async getLinkAnalytics(code, days = 14) {
      const link = await this.getLinkByCode(code);
      if (!link) return null;

      const buckets = buildRecentDateBuckets(days);
      const startIso = `${buckets[0]}T00:00:00.000Z`;

      const { rows } = await pool.query(
        `
        SELECT TO_CHAR(clicked_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day, COUNT(*)::int AS count
        FROM click_events
        WHERE link_code = $1 AND clicked_at >= $2::timestamptz
        GROUP BY day
        `,
        [code, startIso]
      );

      const countByDay = new Map(rows.map((r) => [r.day, Number(r.count)]));
      const dailyClicks = buckets.map((date) => ({
        date,
        clicks: countByDay.get(date) ?? 0,
      }));

      const recentRes = await pool.query(
        `
        SELECT id, referrer, user_agent AS "userAgent", clicked_at AS "clickedAt"
        FROM click_events
        WHERE link_code = $1
        ORDER BY clicked_at DESC, id DESC
        LIMIT 20
        `,
        [code]
      );

      return {
        link,
        dailyClicks,
        recentEvents: recentRes.rows.map((r) => ({
          ...r,
          clickedAt: new Date(r.clickedAt).toISOString(),
        })),
      };
    },

    async getOverallAnalytics(days = 7) {
      const totalsRes = await pool.query(`
        SELECT COUNT(*)::int AS "totalLinks", COALESCE(SUM(clicks), 0)::int AS "totalClicks"
        FROM links
      `);

      const topRes = await pool.query(`
        SELECT id, code, long_url, title, clicks, last_clicked_at, created_at
        FROM links
        ORDER BY clicks DESC, created_at DESC
        LIMIT 8
      `);

      const buckets = buildRecentDateBuckets(days);
      const startIso = `${buckets[0]}T00:00:00.000Z`;

      const dailyRes = await pool.query(
        `
        SELECT TO_CHAR(clicked_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day, COUNT(*)::int AS count
        FROM click_events
        WHERE clicked_at >= $1::timestamptz
        GROUP BY day
        `,
        [startIso]
      );

      const countByDay = new Map(dailyRes.rows.map((r) => [r.day, Number(r.count)]));
      const dailyClicks = buckets.map((date) => ({
        date,
        clicks: countByDay.get(date) ?? 0,
      }));

      return {
        totalLinks: Number(totalsRes.rows[0]?.totalLinks ?? 0),
        totalClicks: Number(totalsRes.rows[0]?.totalClicks ?? 0),
        topLinks: topRes.rows.map(mapLinkRow),
        dailyClicks,
      };
    },

    async close() {
      await pool.end();
    },
  };
}
