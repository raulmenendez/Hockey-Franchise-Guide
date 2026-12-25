import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'child_process';

function commitHash() {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD').toString().trim();
  } catch {
    return 'dev';
  }
}

// base './' so the build works from any folder (GitHub Pages, local file server, etc.)
export default defineConfig({
  base: './',
  define: {
    __APP_BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
    __APP_COMMIT__: JSON.stringify(commitHash()),
  },
  plugins: [
    react(),
    VitePWA({
      // The app asks before reloading onto a new version (see src/pwaUpdate.ts), like the basketball app.
      registerType: 'prompt',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Hockey Franchise Guide',
        short_name: 'Hockey Guide',
        description: 'Guía no oficial para llevar tu franquicia de hockey al día con el calendario real.',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#0b1f3a',
        theme_color: '#0b1f3a',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
        // The photo reader (OCR, ~11 MB) is only downloaded the first time you read a photo.
        // Sync between devices (Firebase SDK) only for those who sign in: cached the first time it is used.
        globIgnores: ['ocr/**', 'assets/firebaseClient-*.js'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => /\/assets\/firebaseClient-[\w-]+\.js$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'cloud-sync-sdk', expiration: { maxEntries: 3 }, cacheableResponse: { statuses: [0, 200] } },
          },
          {
            // Agenda fonts (same as the basketball app): kept for offline use once loaded
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com',
            handler: 'CacheFirst',
            options: { cacheName: 'fonts', expiration: { maxEntries: 30 }, cacheableResponse: { statuses: [0, 200] } },
          },
          {
            urlPattern: ({ url }) => url.pathname.includes('/ocr/'),
            handler: 'CacheFirst',
            options: { cacheName: 'ocr-engine', expiration: { maxEntries: 20 }, cacheableResponse: { statuses: [0, 200] } },
          },
        ],
      },
    }),
  ],
});
