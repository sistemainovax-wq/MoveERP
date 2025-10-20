import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react-swc';
import { resolve } from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/__tests__/setup.ts'],
    css: true,
    pool: 'threads',
    maxThreads: 1,
    minThreads: 1,
    poolOptions: {
      threads: {
        singleThread: true,
      },
    },
    isolate: true,
    sequence: {
      concurrent: false,
    },
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
      '@assist/types': resolve(__dirname, '../../packages/types/src'),
      '@assist/types/*': resolve(__dirname, '../../packages/types/src/*'),
    },
  },
});
