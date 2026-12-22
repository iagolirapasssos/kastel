import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// base './': the same build works at a domain's root (kastel.web.app) and in a subfolder (GitHub Pages: /kastel/).
// The code is open, so the build only minifies (no obfuscation).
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
        watch: resolve(import.meta.dirname, 'watch.html'),
        privacy: resolve(import.meta.dirname, 'privacy.html'),
        terms: resolve(import.meta.dirname, 'terms.html')
      }
    }
  }
});
