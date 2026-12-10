import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  server: { port: 5175, strictPort: true },
  build: { target: 'es2022', sourcemap: true, chunkSizeWarningLimit: 1500 },
});
