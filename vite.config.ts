import { defineConfig } from 'vite';

// base: './' — относительные пути, чтобы сборка работала по адресу /koschei-reach/ на GitHub Pages
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 2500, target: 'es2020' },
});
