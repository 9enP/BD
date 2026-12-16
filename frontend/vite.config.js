import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// запросы /api уходят на Django (порт 8000) — один источник, cookie и CSRF работают
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:8000' } },
})
