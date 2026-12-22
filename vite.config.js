import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// base './': o mesmo build funciona na raiz de um domínio (kastel.web.app) e numa subpasta (GitHub Pages: /kastel/).
// O código é aberto, então o build só minifica (sem ofuscar).
export default defineConfig({
  base: './',
  worker: { format: 'es' },
  server: { port: 5173 },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 800,
    minify: 'terser',
    cssMinify: true,
    terserOptions: {
      compress: { passes: 2, drop_debugger: true, pure_getters: true },
      format: { comments: false }
    },
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, 'index.html'),
        home: resolve(import.meta.dirname, 'home.html'),
        studio: resolve(import.meta.dirname, 'studio.html'),
        assistir: resolve(import.meta.dirname, 'assistir.html'),
        privacidade: resolve(import.meta.dirname, 'privacidade.html'),
        termos: resolve(import.meta.dirname, 'termos.html')
      }
    }
  }
});
