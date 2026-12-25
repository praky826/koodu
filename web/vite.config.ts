import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig(({ command }) => ({
  plugins: [react()],
  build: {
    outDir: 'dist',
    // In watch mode the old files stay while a rebuild runs, so the server never serves a gap.
    emptyOutDir: command === 'build' && !process.argv.includes('--watch'),
    chunkSizeWarningLimit: 900,
  },
}))
