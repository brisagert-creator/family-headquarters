import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// `vite build` -> dist/ (browser app, served by the Family HQ server)
// `vite build --mode receiver` -> dist-receiver/ (Cast receiver, published to GitHub Pages)
export default defineConfig(({ mode }) => {
  const receiver = mode === 'receiver';
  return {
    base: './',
    plugins: [react()],
    build: {
      outDir: receiver ? 'dist-receiver' : 'dist',
      emptyOutDir: true,
      rollupOptions: { input: receiver ? 'receiver.html' : 'index.html' },
    },
    server: {
      proxy: {
        '/ws': { target: 'ws://127.0.0.1:18080', ws: true },
        '/api': 'http://127.0.0.1:18080',
      },
    },
  };
});
