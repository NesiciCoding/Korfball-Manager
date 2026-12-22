import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // Relative asset paths work both locally and on GitHub Pages under a subpath.
  base: './',
  plugins: [react(), tailwindcss()],
  test: {
    // Long economy tests block a worker for ~30s; forks keep the test runner responsive.
    pool: 'forks',
  },
});
