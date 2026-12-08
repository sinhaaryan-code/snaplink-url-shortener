import { createPostgresStore } from './postgres.js';
import { createSqliteStore } from './sqlite.js';

export async function createStore({ databaseUrl, sqlitePath }) {
  const store = databaseUrl
    ? createPostgresStore(databaseUrl)
    : createSqliteStore(sqlitePath);

  await store.init();
  return store;
}

export function isUniqueConstraintError(err) {
  if (!err) return false;
  if (err.code === '23505') return true;
  if (err.code === 'ERR_SQLITE_ERROR' && /unique/i.test(err.message ?? '')) return true;
  return /unique constraint/i.test(err.message ?? '');
}
