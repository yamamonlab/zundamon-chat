import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api/ollama': {
        target: 'http://localhost:11434',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/ollama/, ''),
      },
      '/api/voicevox': {
        target: 'http://localhost:50021',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/voicevox/, ''),
      },
      '/api/whisper': {
        target: 'http://localhost:5100',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/whisper/, ''),
      },
    },
  },
})
