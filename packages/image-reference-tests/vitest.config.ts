import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    exclude: ['dist/**', 'node_modules/**'],
    // The visual-regression suite renders all 18 stocks repeatedly; on slower
    // Windows/CI machines the default 5s per-test budget is too tight.
    testTimeout: 30_000,
  },
});
