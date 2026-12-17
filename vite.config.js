import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react({ babel: { plugins: [['babel-plugin-react-compiler']] } }),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      workbox: {
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        // Pages are always fetched fresh from the network first, so a new deploy is never hidden
        // behind an old cached page. Only the cached copy is used when you are offline.
        navigateFallback: null,
        runtimeCaching: [{
          urlPattern: ({ request, url }) => request.mode === 'navigate' && !/^\/(admin|study|shared)(\/|$)/.test(url.pathname),
          handler: 'NetworkFirst',
          options: { cacheName: 'pages', networkTimeoutSeconds: 4, expiration: { maxEntries: 5 } },
        }],
        // Only the public site's own files are cached; admin, study and diagram code never is.
        globPatterns: ['assets/{index,Site,media}-*.{js,css}', '**/*.{svg,png}'],
      },
      manifest: {
        name: 'Raheelkhan Lohani',
        short_name: 'Raheelkhan',
        description: 'Software engineer portfolio',
        start_url: '/',
        display: 'standalone',
        background_color: '#fbfcfe',
        theme_color: '#fbfcfe',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
  ],
  server: { host: true, port: 5173 },
  build: { chunkSizeWarningLimit: 600 },
})
