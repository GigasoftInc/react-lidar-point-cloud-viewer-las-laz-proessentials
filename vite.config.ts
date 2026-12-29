import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
  // Only the worker uses it, so the development server would find it late and load the page again.
  optimizeDeps: { include: ['laz-perf/lib/worker/laz-perf.js'] },
});
