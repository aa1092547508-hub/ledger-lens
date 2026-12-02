import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Builds one self-contained index.html so it can be hosted as a Claude artifact
// (or any static host). See docs/ARCHITECTURE.md.
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile()],
  css: { postcss: {} }, // Tailwind runs through the Vite plugin; ignore postcss.config.mjs (used by Next.js)
  build: { target: 'es2022', cssCodeSplit: false, assetsInlineLimit: 100_000_000 },
})
