import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Spotify solo acepta redirect http en loopback 127.0.0.1 (no "localhost")
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/HisterApp/' : '/',
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
}))
