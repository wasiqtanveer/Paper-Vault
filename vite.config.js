/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { renameSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * On Vercel, ship the app shell as app.html instead of index.html. Vercel
 * serves a static file before it applies rewrites, so a dist/index.html would
 * answer "/" itself and the crawler rewrite for the home page would never run.
 * vercel.json rewrites every app route (including "/") to /app.html instead.
 * Local dev and preview keep index.html.
 */
const vercelShell = () => ({
  name: 'vercel-app-shell',
  apply: 'build',
  closeBundle() {
    if (!process.env.VERCEL) return
    const out = resolve(import.meta.dirname, 'dist')
    renameSync(resolve(out, 'index.html'), resolve(out, 'app.html'))
  },
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), vercelShell()],
  server: {
    // Pinned, not just preferred. Google sign-in sends Supabase a `redirectTo`
    // of window.location.origin, and Supabase only honours that if the exact
    // origin is in its Redirect URLs allow-list — otherwise it silently falls
    // back to the Site URL (production). A drifting port means a drifting
    // origin, which means local OAuth lands on the deployed site instead.
    // strictPort makes a busy port fail loudly rather than move.
    port: 5173,
    strictPort: true,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
    css: false,
    // supabase.js throws without these; tests never hit the network.
    env: { VITE_SUPABASE_URL: 'http://localhost:54321', VITE_SUPABASE_ANON_KEY: 'test-anon-key' },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/**'],
      exclude: ['src/**/*.test.{js,jsx}', 'src/test/**'],
      // Deliberately low starting floor; raise it as tests are added.
      thresholds: { lines: 3 },
    },
  },
  // Vitest transpiles with esbuild and needs the automatic JSX runtime so
  // source files (which don't import React) work under test. The production
  // build uses oxc and harmlessly ignores this with a one-line notice.
  esbuild: { jsx: 'automatic' },
  build: {
    rollupOptions: {
      output: {
        // Split large, rarely-changing vendors into their own cacheable chunks.
        // Vite 8 (Rolldown) requires manualChunks to be a function.
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          if (id.includes('react-router') || id.includes('/react/') || id.includes('/react-dom/')) {
            return 'react-vendor'
          }
          // framer-motion is deliberately not forced into one chunk: its feature
          // bundle is loaded lazily (see LazyMotion in App.jsx) and a manual chunk
          // would pull it back into the entry path.
          if (id.includes('@supabase')) return 'supabase'
        },
      },
    },
  },
})
