import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createStore } from './db/index.js';

async function main() {
  const config = loadConfig();
  const store = await createStore(config);
  const app = createApp({ store, config });

  const server = app.listen(config.port, () => {
    console.log(
      `URL Shortener API listening on ${config.baseUrl} (port ${config.port}, db: ${store.driver})`
    );
  });

  const shutdown = async () => {
    server.close(async () => {
      await store.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
