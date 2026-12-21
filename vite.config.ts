import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    // Long economy tests block a worker for ~30s; forks keep the test runner responsive.
    pool: 'forks',
  },
});
