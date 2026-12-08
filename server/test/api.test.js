import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { createStore } from '../src/db/index.js';

async function startTestServer() {
  const store = await createStore({ databaseUrl: '', sqlitePath: ':memory:' });
  const app = createApp({
    store,
    config: { baseUrl: '', clientDistDir: '' },
  });

  const server = await new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  return {
    baseUrl,
    close: async () => {
      await new Promise((resolve) => server.close(resolve));
      await store.close();
    },
  };
}

test('POST /shorten creates short URL, GET /:code increments clicks and redirects, CRUD works', async () => {
  const ctx = await startTestServer();

  try {
    // 1. Reject dangerous or invalid URLs
    const badRes = await fetch(`${ctx.baseUrl}/shorten`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'javascript:alert(1)' }),
    });
    assert.equal(badRes.status, 400);

    // 2. Shorten a valid URL with nanoid
    const createRes = await fetch(`${ctx.baseUrl}/shorten`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'https://example.com/docs/getting-started?ref=demo',
        title: 'Example Docs',
      }),
    });
    assert.equal(createRes.status, 201);
    const createdBody = await createRes.json();
    const { link } = createdBody;
    assert.ok(link.code);
    assert.equal(link.code.length, 7);
    assert.equal(link.clicks, 0);
    assert.equal(link.longUrl, 'https://example.com/docs/getting-started?ref=demo');
    assert.equal(link.shortUrl, `${ctx.baseUrl}/${link.code}`);

    // 3. Custom slug creation & duplicate conflict check
    const customRes = await fetch(`${ctx.baseUrl}/shorten`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'nodejs.org/en',
        customCode: 'node-home',
      }),
    });
    assert.equal(customRes.status, 201);
    const customBody = await customRes.json();
    assert.equal(customBody.link.code, 'node-home');
    assert.equal(customBody.link.longUrl, 'https://nodejs.org/en');

    const dupRes = await fetch(`${ctx.baseUrl}/shorten`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'https://nodejs.org',
        customCode: 'node-home',
      }),
    });
    assert.equal(dupRes.status, 409);

    // 4. GET /:code redirects (302) and increments click count
    const redirectRes1 = await fetch(`${ctx.baseUrl}/${link.code}`, { redirect: 'manual' });
    assert.equal(redirectRes1.status, 302);
    assert.equal(
      redirectRes1.headers.get('location'),
      'https://example.com/docs/getting-started?ref=demo'
    );

    const redirectRes2 = await fetch(`${ctx.baseUrl}/${link.code}`, { redirect: 'manual' });
    assert.equal(redirectRes2.status, 302);

    // 5. GET /api/links/:code reflects 2 clicks & daily analytics
    const detailRes = await fetch(`${ctx.baseUrl}/api/links/${link.code}`);
    assert.equal(detailRes.status, 200);
    const detailBody = await detailRes.json();
    assert.equal(detailBody.link.clicks, 2);
    assert.equal(detailBody.recentEvents.length, 2);
    assert.ok(Array.isArray(detailBody.dailyClicks));

    // 6. GET /api/links lists both links and overall totals
    const listRes = await fetch(`${ctx.baseUrl}/api/links`);
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    assert.equal(listBody.links.length, 2);
    assert.equal(listBody.analytics.totalLinks, 2);
    assert.equal(listBody.analytics.totalClicks, 2);

    // 7. PATCH /api/links/:code updates URL & title
    const patchRes = await fetch(`${ctx.baseUrl}/api/links/${link.code}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'https://example.com/updated',
        title: 'Updated Docs',
      }),
    });
    assert.equal(patchRes.status, 200);
    const patchBody = await patchRes.json();
    assert.equal(patchBody.link.longUrl, 'https://example.com/updated');
    assert.equal(patchBody.link.title, 'Updated Docs');

    // 8. DELETE /api/links/:code deletes the link
    const delRes = await fetch(`${ctx.baseUrl}/api/links/${link.code}`, {
      method: 'DELETE',
    });
    assert.equal(delRes.status, 200);

    const missingRes = await fetch(`${ctx.baseUrl}/${link.code}`, { redirect: 'manual' });
    assert.equal(missingRes.status, 404);
  } finally {
    await ctx.close();
  }
});
