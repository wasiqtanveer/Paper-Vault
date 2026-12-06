import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { usePageMeta } from './usePageMeta';
import { DEFAULT_TITLE, SITE_URL } from './seo';

const meta = () => document.querySelector('meta[name="description"]');
const canonical = () => document.querySelector('link[rel="canonical"]');
const robots = () => document.querySelector('meta[name="robots"]');
const og = prop => document.querySelector(`meta[property="${prop}"]`)?.getAttribute('content');

beforeEach(() => {
  document.head.innerHTML = '';
  document.title = '';
  window.history.replaceState(null, '', '/');
});

describe('usePageMeta', () => {
  it('sets the title with the PaperVault suffix', () => {
    renderHook(() => usePageMeta('Browse'));
    expect(document.title).toBe('Browse — PaperVault');
  });

  it('uses the full site title when there is no page title', () => {
    renderHook(() => usePageMeta(''));
    expect(document.title).toBe(DEFAULT_TITLE);
  });

  it('creates the description meta tag when missing', () => {
    renderHook(() => usePageMeta('About', 'All about us'));
    expect(meta().getAttribute('content')).toBe('All about us');
  });

  it('updates an existing description tag instead of adding another', () => {
    const tag = document.createElement('meta');
    tag.setAttribute('name', 'description');
    tag.setAttribute('content', 'old');
    document.head.appendChild(tag);

    renderHook(() => usePageMeta('About', 'new'));
    expect(document.querySelectorAll('meta[name="description"]')).toHaveLength(1);
    expect(meta().getAttribute('content')).toBe('new');
  });

  it('does not create a description tag when none is given', () => {
    renderHook(() => usePageMeta('Login'));
    expect(meta()).toBeNull();
  });

  it('restores the previous description on unmount', () => {
    const tag = document.createElement('meta');
    tag.setAttribute('name', 'description');
    tag.setAttribute('content', 'site default');
    document.head.appendChild(tag);

    const { unmount } = renderHook(() => usePageMeta('About', 'page specific'));
    expect(meta().getAttribute('content')).toBe('page specific');
    unmount();
    expect(meta().getAttribute('content')).toBe('site default');
  });

  it('updates when the inputs change', () => {
    const { rerender } = renderHook(({ t }) => usePageMeta(t), { initialProps: { t: 'One' } });
    expect(document.title).toBe('One — PaperVault');
    rerender({ t: 'Two' });
    expect(document.title).toBe('Two — PaperVault');
  });

  it('sets the canonical and Open Graph URL from the path, without the query string', () => {
    window.history.replaceState(null, '', '/browse?subject=abc&year=2024');
    renderHook(() => usePageMeta('Browse', 'Find papers'));
    expect(canonical().getAttribute('href')).toBe(`${SITE_URL}/browse`);
    expect(og('og:url')).toBe(`${SITE_URL}/browse`);
    expect(og('og:title')).toBe('Browse — PaperVault');
    expect(og('og:description')).toBe('Find papers');
  });

  it('uses an explicit path and share image when given', () => {
    renderHook(() => usePageMeta('Paper', 'A paper', { path: '/paper/1', image: 'https://img.test/p.jpg' }));
    expect(canonical().getAttribute('href')).toBe(`${SITE_URL}/paper/1`);
    expect(og('og:image')).toBe('https://img.test/p.jpg');
  });

  it('marks noindex pages and gives them no canonical', () => {
    renderHook(() => usePageMeta('Sign in', 'Sign in to PaperVault', { noindex: true }));
    expect(robots().getAttribute('content')).toBe('noindex, nofollow');
    expect(canonical()).toBeNull();
  });

  it('removes the robots tag again when a noindex page unmounts', () => {
    const { unmount } = renderHook(() => usePageMeta('Profile', undefined, { noindex: true }));
    expect(robots()).not.toBeNull();
    unmount();
    expect(robots()).toBeNull();
  });

  it('adds and removes the page JSON-LD', () => {
    const { unmount } = renderHook(() => usePageMeta('Paper', 'A paper', { jsonLd: { '@type': 'Thing', name: 'x' } }));
    const ld = document.querySelector('script[type="application/ld+json"]');
    expect(JSON.parse(ld.textContent)).toEqual({ '@type': 'Thing', name: 'x' });
    unmount();
    expect(document.querySelector('script[type="application/ld+json"]')).toBeNull();
  });
});
