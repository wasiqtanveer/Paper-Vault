// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import handler from '../../../api/render.js';
import { SITE_URL } from '../../lib/seo.js';

const SHELL = `<!doctype html><html><head>
    <!-- seo:start -->
    <title>Default</title>
    <!-- seo:end -->
    <script type="module" src="/assets/index.js"></script>
</head><body><div id="root"></div></body></html>`;

const PAPER = {
  id: '11111111-2222-3333-4444-555555555555',
  title: 'Calculus — Dr Khan — 2024 — Fall — Midterm',
  year: 2024, semester: 'Fall', exam_type: 'Midterm',
  image_url: 'https://x.supabase.co/storage/v1/object/public/papers/a.jpg',
  uploaded_at: '2024-11-02T10:00:00Z', subject_id: 'sub-1', status: 'approved',
  subjects: { name: 'Calculus' }, teachers: { name: 'Dr Khan' },
};

function mockFetch({ papers = [PAPER], shell = SHELL } = {}) {
  globalThis.fetch = vi.fn(async url => {
    const u = String(url);
    if (u.endsWith('/index.html')) return new Response(shell);
    if (u.includes('/rest/v1/papers')) {
      const byId = u.match(/id=eq\.([^&]+)/);
      return Response.json(byId ? papers.filter(p => p.id === byId[1]) : papers);
    }
    return new Response('nope', { status: 404 });
  });
}

function call(query) {
  const res = { statusCode: 0, headers: {}, body: '' };
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
  res.status = code => { res.statusCode = code; return res; };
  res.send = body => { res.body = body; return res; };
  return handler({ query, headers: { host: 'example.test', 'x-forwarded-proto': 'https' } }, res).then(() => res);
}

const realFetch = globalThis.fetch;
beforeEach(() => mockFetch());
afterEach(() => { globalThis.fetch = realFetch; });

describe('api/render', () => {
  it('fills in a paper page: title, canonical, Open Graph image, JSON-LD and body', async () => {
    const res = await call({ page: 'paper', id: PAPER.id });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('<title>Calculus — Dr Khan — 2024 — Fall — Midterm Past Paper — PaperVault</title>');
    expect(res.body).toContain(`<link rel="canonical" href="${SITE_URL}/paper/${PAPER.id}" />`);
    expect(res.body).toContain(`<meta property="og:image" content="${PAPER.image_url}" />`);
    expect(res.body).toContain('"@type":"LearningResource"');
    expect(res.body).toContain('"@type":"BreadcrumbList"');
    expect(res.body).toMatch(/<div id="root"><nav[\s\S]*<h1>Calculus — Dr Khan/);
    expect(res.body).not.toContain('<title>Default</title>');
    // The app bundle is still there so a JS-capable crawler gets the real app.
    expect(res.body).toContain('/assets/index.js');
  });

  it('returns a noindex 404 for an unknown or non-public paper', async () => {
    mockFetch({ papers: [] });
    const res = await call({ page: 'paper', id: PAPER.id });
    expect(res.statusCode).toBe(404);
    expect(res.body).toContain('<meta name="robots" content="noindex, nofollow" />');
    expect(res.body).not.toContain('rel="canonical"');
  });

  it('does not query Supabase with an id that is not a UUID', async () => {
    const res = await call({ page: 'paper', id: 'abc)or(1=1' });
    expect(res.statusCode).toBe(404);
    expect(globalThis.fetch.mock.calls.some(([u]) => String(u).includes('rest/v1'))).toBe(false);
  });

  it('escapes HTML in paper fields and keeps "$" patterns literal', async () => {
    mockFetch({ papers: [{ ...PAPER, title: '<script>x</script> $& $1' }] });
    const res = await call({ page: 'paper', id: PAPER.id });
    expect(res.body).not.toContain('<script>x</script>');
    expect(res.body).toContain('&lt;script&gt;x&lt;/script&gt; $&amp; $1');
    // Inside JSON-LD the tag can't be closed early either.
    expect(res.body).toContain('\\u003cscript>x\\u003c/script>');
  });

  it('lists recent papers as plain links on the home page', async () => {
    const res = await call({ page: 'home' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain(`<link rel="canonical" href="${SITE_URL}/" />`);
    expect(res.body).toContain(`<a href="/paper/${PAPER.id}">`);
  });

  it('serves the static pages with their own canonical', async () => {
    const res = await call({ page: 'about' });
    expect(res.body).toContain(`<link rel="canonical" href="${SITE_URL}/about" />`);
    expect(res.body).toContain('<h1>About PaperVault</h1>');
  });

  it('falls back to the untouched shell for an unknown page', async () => {
    const res = await call({ page: 'nope' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe(SHELL);
  });
});
