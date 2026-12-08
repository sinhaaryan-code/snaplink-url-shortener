import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import { createLinksRouter, createRedirectHandler } from './routes/links.js';

export function createApp({ store, config }) {
  const app = express();
  app.set('trust proxy', true);

  app.use(cors());
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      database: store.driver,
    });
  });

  app.use(createLinksRouter({ store, baseUrl: config.baseUrl }));

  // Serve built React app in production when client/dist exists
  const hasBuiltClient =
    config.clientDistDir && fs.existsSync(path.join(config.clientDistDir, 'index.html'));

  if (hasBuiltClient) {
    app.use(express.static(config.clientDistDir));
    app.get('/', (_req, res) => {
      res.sendFile(path.join(config.clientDistDir, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.json({
        name: 'URL Shortener & Click Analytics API',
        database: store.driver,
        endpoints: [
          'POST /shorten',
          'GET /:code',
          'GET /api/links',
          'GET /api/links/:code',
          'PATCH /api/links/:code',
          'DELETE /api/links/:code',
        ],
      });
    });
  }

  // Short-link redirect route: GET /:code
  app.get('/:code', createRedirectHandler({ store }));

  app.use((err, _req, res, _next) => {
    console.error('[server error]', err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}
