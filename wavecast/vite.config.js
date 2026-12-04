import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  build: { cssMinify: false },
  server: {
    proxy: {
      '/api': 'http://localhost:10000',
      '/uploads': 'http://localhost:10000',
    },
  },
})
