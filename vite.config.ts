import { defineConfig } from 'vite';
import { garden } from './tools/vite-garden.ts';

export default defineConfig({
  // Relative URLs, so the build works from any path (GitHub Pages serves it under /garden/).
  base: './',
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    // Never inline assets as data: URLs, and no inline module-preload polyfill.
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
  },
  plugins: [garden()],
  preview: { port: 4173, strictPort: true },
});
