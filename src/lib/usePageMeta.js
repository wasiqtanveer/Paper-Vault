import { useEffect } from 'react';
import { DEFAULT_IMAGE, absoluteUrl, fullTitle } from './seo';

/**
 * Point a <meta>/<link> at a value, creating it if missing. Returns a function
 * that puts the tag back how it was, so a later page that sets less never
 * inherits this one's values.
 */
function setTag(tagName, keyAttr, key, valueAttr, value) {
  let tag = document.head.querySelector(`${tagName}[${keyAttr}="${key}"]`);
  const created = !tag;
  const previous = tag?.getAttribute(valueAttr) ?? null;
  if (!tag) {
    tag = document.createElement(tagName);
    tag.setAttribute(keyAttr, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute(valueAttr, value);
  return () => {
    if (created) tag.remove();
    else if (previous !== null) tag.setAttribute(valueAttr, previous);
  };
}

/**
 * Set the document title and, for public pages, the search and link-preview
 * tags: description, canonical, Open Graph, Twitter and robots.
 *
 * @param {string} title         page title (without the " — PaperVault" suffix); empty for the site title
 * @param {string} [description] meta description; pass one for every public, indexable page
 * @param {object} [options]
 * @param {boolean} [options.noindex] keep the page out of search results (private, error and auth pages)
 * @param {string}  [options.path]    canonical path; defaults to the current path without its query string
 * @param {string}  [options.image]   absolute share image URL; defaults to the site image
 * @param {object|object[]} [options.jsonLd] schema.org data for this page
 */
export function usePageMeta(title, description, options = {}) {
  const { noindex = false, path, image, jsonLd } = options;
  const jsonLdText = jsonLd ? JSON.stringify(jsonLd) : '';

  useEffect(() => {
    const docTitle = fullTitle(title);
    document.title = docTitle;
    const restore = [];

    if (noindex) restore.push(setTag('meta', 'name', 'robots', 'content', 'noindex, nofollow'));

    if (description) {
      // The canonical never carries the query string: Browse filters are views
      // of one page, not separate pages.
      const url = absoluteUrl(path ?? window.location.pathname);
      const img = image || DEFAULT_IMAGE;
      restore.push(
        setTag('meta', 'name', 'description', 'content', description),
        setTag('meta', 'property', 'og:title', 'content', docTitle),
        setTag('meta', 'property', 'og:description', 'content', description),
        setTag('meta', 'property', 'og:url', 'content', url),
        setTag('meta', 'property', 'og:image', 'content', img),
        setTag('meta', 'name', 'twitter:title', 'content', docTitle),
        setTag('meta', 'name', 'twitter:description', 'content', description),
        setTag('meta', 'name', 'twitter:image', 'content', img),
      );
      if (!noindex) restore.push(setTag('link', 'rel', 'canonical', 'href', url));
    }

    let ld = null;
    if (jsonLdText) {
      ld = document.createElement('script');
      ld.type = 'application/ld+json';
      ld.dataset.page = '';
      ld.textContent = jsonLdText;
      document.head.appendChild(ld);
    }

    return () => {
      restore.reverse().forEach(fn => fn());
      ld?.remove();
    };
  }, [title, description, noindex, path, image, jsonLdText]);
}
