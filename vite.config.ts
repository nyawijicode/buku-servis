import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const portProxy = process.env.DEV_PROXY_PORT || '3000';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.DEV_PROXY_TARGET || `http://127.0.0.1:${portProxy}`,
        changeOrigin: true,
      },
    },
  },
  css: {
    modules: {
      localsConvention: 'camelCaseOnly',
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
