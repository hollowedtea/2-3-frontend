import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  build: { cssMinify: false },
  server: {
    proxy: {
      '/api': 'http://localhost:10000',
      '/music': 'http://localhost:10000',
      '/covers': 'http://localhost:10000',
      '/images': 'http://localhost:10000',
    },
  },
})
