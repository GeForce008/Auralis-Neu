import { defineConfig } from 'vite';
import { resolve } from 'node:path';
export default defineConfig({
  // GitHub Pages (Projektseite): /Auralis-Neu/ – lokal relativ, damit
  // Dev-Server und Testpaket (START.bat) unverändert laufen.
  // Texturen/Basis laden über import.meta.env.BASE_URL, nicht absolut.
  base: process.env.GITHUB_ACTIONS ? '/Auralis-Neu/' : './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        editor: resolve(__dirname, 'editor.html'),
      },
    },
  },
});
