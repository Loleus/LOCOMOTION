import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './',
  build: { target: 'es2019', chunkSizeWarningLimit: 550 },
  server: { host: '0.0.0.0', allowedHosts: true, hmr: { overlay: false } },
  preview: { host: '0.0.0.0', allowedHosts: true }
})
