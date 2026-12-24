import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  // Support both GitHub Pages subpath (via VITE_BASE_PATH) and relative root hosting (Vercel / local)
  const base = env.VITE_BASE_PATH || './';

  return {
    base,
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'auto',
        includeAssets: [
          'icons/icon.svg',
          'icons/icon-192.png',
          'icons/icon-512.png',
          'data/manifest.json',
          'data/chapter-reviews.json',
          'data/banks/*.json',
          'audio/podcast-manifest.json',
        ],
        manifest: {
          name: '习概闭卷刷题与背诵（离线版）',
          short_name: '习概刷题',
          description: '《习近平新时代中国特色社会主义思想概论》暗黑护眼离线刷题、防坑辨析与三层挖空背诵工具',
          theme_color: '#0B1120',
          background_color: '#0B1120',
          display: 'standalone',
          orientation: 'any',
          lang: 'zh-CN',
          start_url: './',
          scope: './',
          icons: [
            {
              src: 'icons/icon-192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any maskable',
            },
            {
              src: 'icons/icon-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any maskable',
            },
            {
              src: 'icons/icon.svg',
              sizes: 'any',
              type: 'image/svg+xml',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,json,woff2}'],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          runtimeCaching: [
            {
              urlPattern: /\/data\/.*\.json$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'xigai-question-banks',
                expiration: {
                  maxEntries: 64,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
              },
            },
            {
              urlPattern: /\/audio\/podcast\/.*\.mp3$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'xigai-podcast-audio-v1',
                rangeRequests: true,
                cacheableResponse: {
                  statuses: [0, 200],
                },
                expiration: {
                  maxEntries: 64,
                  maxAgeSeconds: 60 * 60 * 24 * 60,
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
  };
});
