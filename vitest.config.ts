import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'packages/**/*.test.ts',
      'apps/**/*.test.ts',
      'tools/architecture/**/*.test.ts',
      'tools/cli/src/**/*.test.ts',
      'tools/content-pipeline/src/**/*.test.ts',
      'tools/performance/**/*.test.ts',
    ],
    environment: 'node',
    coverage: {
      reporter: ['text', 'html'],
      include: ['packages/**/src/**/*.ts'],
    },
  },
});
