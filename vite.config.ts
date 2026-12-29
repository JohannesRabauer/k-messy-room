import { defineConfig } from 'vitest/config';

// Relative base: the same build works on GitHub Pages and on any other static host.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 1200 },
  test: { include: ['tests/**/*.test.ts'] }
});
