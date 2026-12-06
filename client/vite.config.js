import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['chronos.svg', 'chronos-192.png', 'chronos-512.png'],
      manifest: {
        name: 'Chronos',
        short_name: 'Chronos',
        theme_color: '#111827',
        background_color: '#111827',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/chronos-192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: '/chronos-512.png',
            sizes: '512x512',
            type: 'image/png'
          }
        ]
      },
      workbox: {
        navigateFallbackDenylist: [/^\/api(?:\/|$)/],
        runtimeCaching: [
          {
            urlPattern: /\/api(?:\/|$)/,
            handler: 'NetworkOnly'
          }
        ]
      }
    })
  ]
});
