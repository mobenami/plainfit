import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // Icons and favicon links are generated at build time from public/favicon.svg.
      pwaAssets: { image: 'public/favicon.svg', overrideManifestIcons: true },
      manifest: {
        name: 'PlainFit',
        short_name: 'PlainFit',
        description: 'Simple bodyweight workouts at home that progress with you.',
        theme_color: '#0f172a',
        background_color: '#0f172a',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
      },
      workbox: {
        // SPA: serve index.html for any navigation while offline.
        navigateFallback: '/index.html',
        globPatterns: ['**/*.{js,css,html,svg,png,ico,json}'],
      },
    }),
  ],
})
