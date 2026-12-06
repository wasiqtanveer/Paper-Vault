/**
 * Search and link-preview metadata, shared by the app (usePageMeta) and the
 * crawler renderer (api/render.js). Plain JS with no browser or Vite globals so
 * both sides can import it and the two can never describe a page differently.
 */

export const SITE_URL = 'https://paper-vault-ivory.vercel.app';
export const SITE_NAME = 'PaperVault';
export const DEFAULT_TITLE = 'PaperVault — Past Exam Papers, Shared by Students';
export const DEFAULT_IMAGE = `${SITE_URL}/og-image.png`;

/** The public, indexable pages. Titles are without the " — PaperVault" suffix. */
export const PAGE_META = {
  home: {
    path: '/',
    title: '',
    heading: 'Past exam papers, shared by students',
    description:
      'PaperVault is a free, moderated library of university past exam papers. Search by subject, teacher, year and semester, download the scans, or upload your own.',
  },
  browse: {
    path: '/browse',
    title: 'Browse Past Exam Papers',
    heading: 'Browse past exam papers',
    description:
      'Search and filter every approved past exam paper on PaperVault by subject, teacher, year, semester and exam type. Free to view and download.',
  },
  about: {
    path: '/about',
    title: 'About',
    heading: 'About PaperVault',
    description:
      'Why PaperVault was built, how uploads are moderated, and how to contribute to the student-run past paper library.',
  },
  hallOfFame: {
    path: '/hall-of-fame',
    title: 'Hall of Fame',
    heading: 'Hall of Fame',
    description:
      'The students and contributors who keep the PaperVault past paper library growing.',
  },
};

/** "<title> — PaperVault", or the full site title when there is no page title. */
export function fullTitle(title) {
  return title ? `${title} — ${SITE_NAME}` : DEFAULT_TITLE;
}

export function absoluteUrl(path) {
  return `${SITE_URL}${path === '/' ? '/' : path.replace(/\/+$/, '')}`;
}

const clip = (text, max) => (text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`);

/** Title and description for one paper, built from its fields rather than prose. */
export function paperMeta(paper) {
  const subject = paper.subjects?.name;
  const teacher = paper.teachers?.name;
  const exam = paper.exam_type;
  const term = [paper.semester, paper.year].filter(Boolean).join(' ');

  const title = `${paper.title} Past Paper`;
  const what = [exam, 'past paper'].filter(Boolean).join(' ');
  const forWhat = subject ? ` for ${subject}` : '';
  const byWhom = teacher ? ` (${teacher})` : '';
  const when = term ? `, ${term}` : '';
  const description = clip(
    `${what.charAt(0).toUpperCase()}${what.slice(1)}${forWhat}${byWhom}${when}. View and download the scanned paper free on PaperVault, the student-run past paper library.`,
    300,
  );
  return { title, description, path: `/paper/${paper.id}`, image: paper.image_url || DEFAULT_IMAGE };
}

/** schema.org data for a paper page: the paper itself plus its breadcrumb trail. */
export function paperJsonLd(paper) {
  const url = absoluteUrl(`/paper/${paper.id}`);
  const subject = paper.subjects?.name;
  const resource = {
    '@context': 'https://schema.org',
    '@type': 'LearningResource',
    '@id': url,
    url,
    name: paper.title,
    description: paperMeta(paper).description,
    learningResourceType: 'Past exam paper',
    educationalLevel: 'University',
    isAccessibleForFree: true,
    inLanguage: 'en',
    isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: absoluteUrl('/') },
  };
  if (subject) resource.about = { '@type': 'Thing', name: subject };
  if (paper.image_url) resource.image = paper.image_url;
  if (paper.uploaded_at) resource.datePublished = paper.uploaded_at;
  if (paper.year) resource.temporalCoverage = String(paper.year);
  if (paper.teachers?.name) resource.contributor = { '@type': 'Person', name: paper.teachers.name };

  const crumbs = [
    { name: 'Home', path: '/' },
    { name: 'Browse', path: '/browse' },
    ...(subject && paper.subject_id
      ? [{ name: subject, path: `/browse?subject=${encodeURIComponent(paper.subject_id)}` }]
      : []),
    { name: paper.title, path: `/paper/${paper.id}` },
  ];
  const breadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.name,
      item: absoluteUrl(c.path),
    })),
  };
  return [resource, breadcrumb];
}
