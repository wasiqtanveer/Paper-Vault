import { PAGE_META, absoluteUrl } from '../src/lib/seo.js';
import { rest } from './_supabase.js';

/**
 * /sitemap.xml (rewritten here in vercel.json): the public pages plus every
 * approved paper, read live so a newly approved paper is discoverable within
 * the cache window rather than at the next deploy.
 */
const PAGE_SIZE = 1000; // PostgREST's default row cap
const MAX_URLS = 45000; // under the 50,000-per-sitemap limit

const xmlEscape = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
const day = iso => (iso ? new Date(iso).toISOString().slice(0, 10) : null);

async function approvedPapers() {
  const rows = [];
  for (let offset = 0; offset < MAX_URLS; offset += PAGE_SIZE) {
    const page = await rest(
      `papers?select=id,uploaded_at,reviewed_at&status=eq.approved&order=uploaded_at.desc&limit=${PAGE_SIZE}&offset=${offset}`,
    );
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return rows;
}

export default async function handler(req, res) {
  let papers = [];
  let ok = true;
  try {
    papers = await approvedPapers();
  } catch (err) {
    // Still serve the static pages; a sitemap missing papers for an hour is
    // better than one that errors and gets dropped by the crawler.
    ok = false;
    console.error('sitemap: could not list papers', err);
  }

  const newest = day(papers[0]?.reviewed_at ?? papers[0]?.uploaded_at);
  const entry = (path, lastmod) =>
    `  <url><loc>${xmlEscape(absoluteUrl(path))}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`;

  const urls = [
    entry(PAGE_META.home.path, newest),
    entry(PAGE_META.browse.path, newest),
    entry(PAGE_META.about.path),
    entry(PAGE_META.hallOfFame.path),
    ...papers.map(p => entry(`/paper/${p.id}`, day(p.reviewed_at ?? p.uploaded_at))),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  // Cache at the edge; a failed read is cached briefly so it retries soon.
  res.setHeader('Cache-Control', ok
    ? 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400'
    : 'public, max-age=0, s-maxage=60');
  res.status(200).send(xml);
}
