import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e/release',
  outputDir: './test-results/release',
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    channel: process.env.PLAYWRIGHT_CHANNEL,
    trace: 'retain-on-failure',
    launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] },
    baseURL: 'http://127.0.0.1:4180',
  },
  webServer: [
    {
      command: 'pnpm exec tsx tools/production-preview.ts',
      url: 'http://127.0.0.1:4180/',
    },
    {
      command:
        'pnpm --filter @wgs/runtime-validation exec vite --host 127.0.0.1 --port 4181 --strictPort',
      url: 'http://127.0.0.1:4181/',
    },
  ],
});
