import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // MapLibre loads its worker from a URL relative to its own module. Pre-bundling moves the module and breaks that URL.
  optimizeDeps: { exclude: ['maplibre-gl'] },
})
