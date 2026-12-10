import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  testIgnore: '**/release/**',
  outputDir: './test-results/e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Opt into an installed Chromium channel when the bundled download is unavailable.
        channel: process.env.PLAYWRIGHT_CHANNEL,
      },
    },
  ],
  webServer: [
    {
      command: 'pnpm --filter @wgs/demo exec vite --host 127.0.0.1 --port 4173',
      env: {
        VITE_PUZZLE_URL: 'http://127.0.0.1:4174/',
        VITE_TOWER_DEFENSE_URL: 'http://127.0.0.1:4175/',
      },
      url: 'http://127.0.0.1:4173',
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'pnpm --filter @games/puzzle exec vite --host 127.0.0.1 --port 4174',
      url: 'http://127.0.0.1:4174',
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'pnpm --filter @games/tower-defense exec vite --host 127.0.0.1 --port 4175',
      url: 'http://127.0.0.1:4175',
      reuseExistingServer: !process.env.CI,
    },
  ],
});
