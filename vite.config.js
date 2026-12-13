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
        // Never serve a cached shell for the admin area or the API.
        navigateFallbackDenylist: [/^\/admin/, /^\/study/, /^\/shared/, /^\/api/],
        // Keep study and diagram code out of visitors' offline cache.
        globPatterns: ['index.html', 'assets/{index,Site,media}-*.{js,css}', '**/*.{svg,png}'],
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
