import express from 'express';
import { nanoid } from 'nanoid';
import { isUniqueConstraintError } from '../db/index.js';
import {
  isReservedCode,
  normalizeHttpUrl,
  validateCustomCode,
} from '../utils/validateUrl.js';

function withShortUrl(link, baseUrl) {
  return {
    ...link,
    shortUrl: `${baseUrl}/${link.code}`,
  };
}

function getBaseUrl(req, configuredBaseUrl) {
  if (configuredBaseUrl) return configuredBaseUrl;
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.get('host');
  return `${proto}://${host}`;
}

async function generateUniqueCode(store) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = nanoid(7);
    if (isReservedCode(candidate)) continue;
    const existing = await store.getLinkByCode(candidate);
    if (!existing) return candidate;
  }
  return nanoid(10);
}

export function createLinksRouter({ store, baseUrl }) {
  const router = express.Router();

  /**
   * POST /shorten
   * Body: { url: string, customCode?: string, title?: string }
   */
  router.post('/shorten', async (req, res, next) => {
    try {
      const rawUrl = req.body?.url ?? req.body?.longUrl;
      const urlCheck = normalizeHttpUrl(rawUrl);
      if (!urlCheck.valid) {
        return res.status(400).json({ error: urlCheck.error });
      }

      const customCheck = validateCustomCode(req.body?.customCode ?? req.body?.code);
      if (!customCheck.valid) {
        return res.status(400).json({ error: customCheck.error });
      }

      const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
      const title = rawTitle || null;
      const resolvedBaseUrl = getBaseUrl(req, baseUrl);

      if (customCheck.code) {
        try {
          const created = await store.createLink({
            code: customCheck.code,
            longUrl: urlCheck.url,
            title,
          });
          return res.status(201).json({ link: withShortUrl(created, resolvedBaseUrl) });
        } catch (err) {
          if (isUniqueConstraintError(err)) {
            return res.status(409).json({
              error: `The slug "${customCheck.code}" is already in use. Please choose another.`,
            });
          }
          throw err;
        }
      }

      // Auto-generated nanoid slug with collision retry
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const code = await generateUniqueCode(store);
        try {
          const created = await store.createLink({
            code,
            longUrl: urlCheck.url,
            title,
          });
          return res.status(201).json({ link: withShortUrl(created, resolvedBaseUrl) });
        } catch (err) {
          if (isUniqueConstraintError(err) && attempt < 4) {
            continue;
          }
          throw err;
        }
      }
    } catch (err) {
      return next(err);
    }
  });

  /**
   * GET /api/links
   * Lists all created links and overall analytics summary.
   */
  router.get('/api/links', async (req, res, next) => {
    try {
      const search = typeof req.query.q === 'string' ? req.query.q : '';
      const resolvedBaseUrl = getBaseUrl(req, baseUrl);
      const [links, analytics] = await Promise.all([
        store.listLinks({ search }),
        store.getOverallAnalytics(7),
      ]);

      res.json({
        links: links.map((link) => withShortUrl(link, resolvedBaseUrl)),
        analytics: {
          ...analytics,
          topLinks: analytics.topLinks.map((link) => withShortUrl(link, resolvedBaseUrl)),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  /**
   * GET /api/links/:code
   * Detailed analytics for a single short link.
   */
  router.get('/api/links/:code', async (req, res, next) => {
    try {
      const { code } = req.params;
      const days = Math.min(Math.max(Number(req.query.days) || 14, 1), 60);
      const data = await store.getLinkAnalytics(code, days);
      if (!data) {
        return res.status(404).json({ error: `Short link "${code}" not found.` });
      }
      const resolvedBaseUrl = getBaseUrl(req, baseUrl);
      return res.json({
        ...data,
        link: withShortUrl(data.link, resolvedBaseUrl),
      });
    } catch (err) {
      return next(err);
    }
  });

  /**
   * PATCH /api/links/:code
   * Update destination URL or title.
   */
  router.patch('/api/links/:code', async (req, res, next) => {
    try {
      const { code } = req.params;
      let nextUrl;
      if (req.body?.url !== undefined || req.body?.longUrl !== undefined) {
        const urlCheck = normalizeHttpUrl(req.body?.url ?? req.body?.longUrl);
        if (!urlCheck.valid) {
          return res.status(400).json({ error: urlCheck.error });
        }
        nextUrl = urlCheck.url;
      }

      const nextTitle =
        req.body?.title !== undefined
          ? (typeof req.body.title === 'string' ? req.body.title.trim().slice(0, 120) : '') || null
          : undefined;

      const updated = await store.updateLink(code, {
        longUrl: nextUrl,
        title: nextTitle,
      });

      if (!updated) {
        return res.status(404).json({ error: `Short link "${code}" not found.` });
      }

      const resolvedBaseUrl = getBaseUrl(req, baseUrl);
      return res.json({ link: withShortUrl(updated, resolvedBaseUrl) });
    } catch (err) {
      return next(err);
    }
  });

  /**
   * DELETE /api/links/:code
   */
  router.delete('/api/links/:code', async (req, res, next) => {
    try {
      const deleted = await store.deleteLink(req.params.code);
      if (!deleted) {
        return res.status(404).json({ error: `Short link "${req.params.code}" not found.` });
      }
      return res.json({ deleted: true, code: req.params.code });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

export function createRedirectHandler({ store }) {
  /**
   * GET /:code
   * Increments click count in the database and redirects (302) to longUrl.
   */
  return async (req, res, next) => {
    try {
      const { code } = req.params;
      if (!code || isReservedCode(code)) {
        return next();
      }

      const referrer = req.get('referer') || null;
      const userAgent = req.get('user-agent') || null;

      const updated = await store.recordClick(code, { referrer, userAgent });
      if (!updated) {
        return res.status(404).json({ error: `Short link "${code}" was not found.` });
      }

      return res.redirect(302, updated.longUrl);
    } catch (err) {
      return next(err);
    }
  };
}
