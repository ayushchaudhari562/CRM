// The privacy page is public (the stores need a link) and must list what the app collects.
import { makeApp } from './helpers';
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';

const app = makeApp();
after(() => app.close());

describe('GET /privacy', () => {
  it('opens without login, as HTML, and covers the data the app collects', async () => {
    const r = await app.inject({ method: 'GET', url: '/privacy', remoteAddress: '10.7.0.1' });
    assert.equal(r.statusCode, 200);
    assert.match(r.headers['content-type'] as string, /text\/html/);
    for (const word of ['Location', 'selfie', 'voice notes', 'WhatsApp', 'Supabase', 'Ola Maps', 'punched in']) {
      assert.ok(r.body.includes(word), `privacy page should mention ${word}`);
    }
  });
});
