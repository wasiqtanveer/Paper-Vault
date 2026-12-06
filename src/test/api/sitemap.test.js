// @vitest-environment node
import { describe, it, expect, vi, afterEach } from 'vitest';
import handler from '../../../api/sitemap.js';
import { SITE_URL } from '../../lib/seo.js';

function call() {
  const res = { statusCode: 0, headers: {}, body: '' };
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
  res.status = code => { res.statusCode = code; return res; };
  res.send = body => { res.body = body; return res; };
  return handler({ query: {}, headers: {} }, res).then(() => res);
}

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; vi.restoreAllMocks(); });

describe('api/sitemap', () => {
  it('lists the public pages and every approved paper with a lastmod', async () => {
    globalThis.fetch = vi.fn(async () => Response.json([
      { id: 'p1', uploaded_at: '2025-03-01T00:00:00Z', reviewed_at: '2025-03-04T09:00:00Z' },
      { id: 'p2', uploaded_at: '2025-02-01T00:00:00Z', reviewed_at: null },
    ]));
    const res = await call();
    expect(res.headers['content-type']).toContain('application/xml');
    expect(res.body).toContain(`<loc>${SITE_URL}/</loc><lastmod>2025-03-04</lastmod>`);
    expect(res.body).toContain(`<loc>${SITE_URL}/about</loc>`);
    expect(res.body).toContain(`<loc>${SITE_URL}/paper/p1</loc><lastmod>2025-03-04</lastmod>`);
    expect(res.body).toContain(`<loc>${SITE_URL}/paper/p2</loc><lastmod>2025-02-01</lastmod>`);
    expect(String(globalThis.fetch.mock.calls[0][0])).toContain('status=eq.approved');
  });

  it('pages through more than one batch of papers', async () => {
    const batch = n => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, uploaded_at: null, reviewed_at: null }));
    globalThis.fetch = vi.fn()
      .mockResolvedValueOnce(Response.json(batch(1000)))
      .mockResolvedValueOnce(Response.json(batch(3)));
    const res = await call();
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
    expect(String(globalThis.fetch.mock.calls[1][0])).toContain('offset=1000');
    expect(res.body.match(/<url>/g)).toHaveLength(4 + 1003);
  });

  it('still serves the static pages, briefly cached, when Supabase fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    globalThis.fetch = vi.fn(async () => new Response('down', { status: 503 }));
    const res = await call();
    expect(res.statusCode).toBe(200);
    expect(res.body.match(/<url>/g)).toHaveLength(4);
    expect(res.headers['cache-control']).toContain('s-maxage=60');
  });
});
