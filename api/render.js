import {
  PAGE_META, DEFAULT_IMAGE, SITE_NAME, absoluteUrl, fullTitle, paperMeta, paperJsonLd,
} from '../src/lib/seo.js';
import { rest, PAPER_FIELDS, UUID } from './_supabase.js';

/**
 * Crawler and link-preview HTML for the public pages.
 *
 * vercel.json sends requests from known bots (search engines, AI crawlers, and
 * the WhatsApp/Slack/Discord/X link unfurlers) for /, /browse, /about,
 * /hall-of-fame and /paper/:id here. People still get the static SPA. This
 * returns the same app shell with the page's real title, description,
 * canonical, Open Graph tags and JSON-LD filled in, plus a plain-HTML copy of
 * the page's content inside #root. Most of those bots don't run JavaScript.
 * React replaces #root on its first render, so browsers that do run it see the
 * normal app.
 */

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// JSON inside <script> must not be able to close the tag.
const ldScript = data => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

const SHELL_TTL_MS = 5 * 60 * 1000;
let shell = { html: null, at: 0 };

/** The built app shell, fetched from this deployment and kept warm for a few minutes. */
async function loadShell(origin) {
  if (shell.html && Date.now() - shell.at < SHELL_TTL_MS) return shell.html;
  try {
    // Vercel builds ship the shell as app.html (see vite.config.js); local builds as index.html.
    let res = await fetch(`${origin}/app.html`, { signal: AbortSignal.timeout(3000) });
    if (res.status === 404) res = await fetch(`${origin}/index.html`, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) throw new Error(`app shell ${res.status}`);
    const html = await res.text();
    if (!html.includes('<!-- seo:start') || !html.includes('<div id="root">')) throw new Error('index.html is missing its markers');
    shell = { html, at: Date.now() };
    return html;
  } catch (err) {
    console.error('render: falling back to a bare shell', err);
    return `<!doctype html><html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" />\n<!-- seo:start --><!-- seo:end -->\n</head><body><div id="root"></div></body></html>`;
  }
}

function headTags({ title, description, path, image, noindex, jsonLd = [] }) {
  const docTitle = fullTitle(title);
  const url = absoluteUrl(path);
  const img = image || DEFAULT_IMAGE;
  return [
    `<title>${esc(docTitle)}</title>`,
    `<meta name="description" content="${esc(description)}" />`,
    noindex ? '<meta name="robots" content="noindex, nofollow" />' : `<link rel="canonical" href="${esc(url)}" />`,
    `<meta property="og:title" content="${esc(docTitle)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:url" content="${esc(url)}" />`,
    `<meta property="og:image" content="${esc(img)}" />`,
    `<meta name="twitter:title" content="${esc(docTitle)}" />`,
    `<meta name="twitter:description" content="${esc(description)}" />`,
    `<meta name="twitter:image" content="${esc(img)}" />`,
    ...jsonLd.map(ldScript),
  ].join('\n    ');
}

const NAV = `<nav aria-label="Site"><a href="/">${SITE_NAME}</a> · <a href="/browse">Browse papers</a> · <a href="/about">About</a> · <a href="/hall-of-fame">Hall of Fame</a></nav>`;

function paperLine(p) {
  const bits = [p.subjects?.name, p.exam_type, [p.semester, p.year].filter(Boolean).join(' ')].filter(Boolean);
  return `<li><a href="/paper/${esc(p.id)}">${esc(p.title)}</a>${bits.length ? ` (${esc(bits.join(', '))})` : ''}</li>`;
}

async function recentPapers(limit) {
  try {
    return await rest(`papers?select=${PAPER_FIELDS}&status=eq.approved&order=uploaded_at.desc&limit=${limit}`);
  } catch (err) {
    console.error('render: could not list papers', err);
    return [];
  }
}

function staticPage(key, extraBody = '') {
  const page = PAGE_META[key];
  return {
    status: 200,
    head: { ...page },
    body: `${NAV}<main><h1>${esc(page.heading)}</h1><p>${esc(page.description)}</p>${extraBody}</main>`,
  };
}

async function renderPage(page, id) {
  switch (page) {
    case 'home': {
      const papers = await recentPapers(24);
      return staticPage('home', papers.length
        ? `<h2>Recently added past papers</h2><ul>${papers.map(paperLine).join('')}</ul><p><a href="/browse">Browse all papers</a></p>`
        : '');
    }
    case 'browse': {
      const papers = await recentPapers(200);
      return staticPage('browse', papers.length ? `<ul>${papers.map(paperLine).join('')}</ul>` : '');
    }
    case 'about':
      return staticPage('about');
    case 'hall-of-fame':
      return staticPage('hallOfFame');
    case 'paper': {
      let paper = null;
      if (UUID.test(id ?? '')) {
        const rows = await rest(`papers?select=${PAPER_FIELDS}&id=eq.${id}&status=eq.approved&limit=1`);
        paper = rows[0] ?? null;
      }
      if (!paper) {
        return {
          status: 404,
          head: { title: 'Paper not found', description: 'This paper does not exist or is not public.', path: `/paper/${id ?? ''}`, noindex: true },
          body: `${NAV}<main><h1>Paper not found</h1><p><a href="/browse">Browse past papers</a></p></main>`,
        };
      }
      const meta = paperMeta(paper);
      const rows = [
        ['Subject', paper.subjects?.name],
        ['Teacher', paper.teachers?.name],
        ['Exam', paper.exam_type],
        ['Year', paper.year],
        ['Semester', paper.semester],
      ].filter(([, v]) => v);
      return {
        status: 200,
        head: { ...meta, jsonLd: paperJsonLd(paper) },
        body: `${NAV}<main><h1>${esc(paper.title)}</h1><p>${esc(meta.description)}</p>`
          + `<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`
          + `<img src="${esc(paper.image_url)}" alt="${esc(`Scanned exam paper: ${paper.title}`)}" />`
          + `<p><a href="${esc(paper.image_url)}">Download the paper</a> · <a href="/browse">More past papers</a></p></main>`,
      };
    }
    default:
      return null;
  }
}

export default async function handler(req, res) {
  const { page, id } = req.query;
  const proto = req.headers['x-forwarded-proto'] ?? 'https';
  const origin = `${proto}://${req.headers['x-forwarded-host'] ?? req.headers.host}`;

  const [html, result] = await Promise.all([
    loadShell(origin),
    renderPage(page, id).catch(err => {
      console.error('render: page failed', err);
      return null;
    }),
  ]);

  // Unknown page or a failed read: hand back the plain shell and let the app
  // render it client-side, as it would for anyone else.
  if (!result) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60');
    return res.status(200).send(html);
  }

  // Function replacers: a "$&" in a paper title must stay literal text.
  const out = html
    .replace(/<!-- seo:start[\s\S]*?<!-- seo:end -->/, () => headTags(result.head))
    .replace('<div id="root"></div>', () => `<div id="root">${result.body}</div>`);

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=600, stale-while-revalidate=86400');
  return res.status(result.status).send(out);
}
