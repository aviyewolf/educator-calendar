// Runs only the UI in a regular browser (with in-browser sample data instead of
// the database), for quick visual checks: `npm run web`. Does not start Electron.
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  root: resolve('src/renderer'),
  resolve: { alias: { '@shared': resolve('src/shared'), '@': resolve('src/renderer/src') } },
  plugins: [react(), tailwindcss()],
  server: { port: 5173, strictPort: true }
})
