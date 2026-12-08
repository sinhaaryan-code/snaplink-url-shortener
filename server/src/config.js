import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '..');

export function loadConfig(overrides = {}) {
  const port = Number(overrides.port ?? process.env.PORT ?? 3001);
  const baseUrl = (overrides.baseUrl ?? process.env.BASE_URL ?? `http://localhost:${port}`).replace(/\/+$/, '');
  const databaseUrl = overrides.databaseUrl ?? process.env.DATABASE_URL ?? '';
  const sqlitePath =
    overrides.sqlitePath ??
    (process.env.SQLITE_PATH
      ? path.resolve(serverRoot, process.env.SQLITE_PATH)
      : path.join(serverRoot, 'data', 'links.db'));

  return {
    port,
    baseUrl,
    databaseUrl,
    sqlitePath,
    clientDistDir: path.resolve(serverRoot, '..', 'client', 'dist'),
  };
}
