import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// Spotify solo acepta redirect http en loopback 127.0.0.1 (no "localhost").
// En GitHub Pages la app vive bajo /HisterApp/.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/HisterApp/' : '/',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png'],
      manifest: {
        name: 'HitsterApp',
        short_name: 'HitsterApp',
        description: 'Juego de línea de tiempo musical con tus propias playlists',
        lang: 'es',
        theme_color: '#0a0a0a',
        background_color: '#0a0a0a',
        display: 'standalone',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
  ],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
}))
