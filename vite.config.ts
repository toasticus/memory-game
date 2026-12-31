import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages serves the site from /memory-game/; the deploy workflow sets BASE_PATH.
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        name: 'Brain Games',
        short_name: 'Brain Games',
        description: 'A morning workout for your memory and your wits.',
        theme_color: '#1B2333',
        background_color: '#F7F3EA',
        display: 'standalone',
        orientation: 'portrait',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Cache the app, the people bank and every face so it all works offline.
        globPatterns: ['**/*.{js,css,html,woff2,svg,png,json,webp}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        // Super Chef is a separate game under the same address; leave its pages alone.
        navigateFallbackDenylist: [/\/super-chef(\/|$)/],
      },
    }),
  ],
  test: { include: ['src/**/*.test.ts', 'tools/**/*.test.ts'] },
} as any);
