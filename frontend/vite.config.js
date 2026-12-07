import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const analysisProxy = { '/api/v1/analysis': 'http://127.0.0.1:18084' }

export default defineConfig({
  plugins: [react()],
  server: { proxy: analysisProxy },
  preview: { proxy: analysisProxy },
})
