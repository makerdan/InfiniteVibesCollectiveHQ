import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

const localChromium = '/repl/tools/bin/chromium';
const hqTestPort = Number(process.env.HQ_TEST_PORT ?? 21384);

export default defineConfig({
  testDir: './tests',
  outputDir: '/tmp/infinite-vibes-hq-playwright-results',
  fullyParallel: false,
  reporter: 'list',
  timeout: 45_000,
  use: {
    ...devices['Desktop Chrome'],
    baseURL: process.env.TEST_BASE_URL ?? 'http://localhost:80',
    launchOptions: {
      ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
        ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
        : existsSync(localChromium)
          ? { executablePath: localChromium }
          : {}),
      args: ['--no-sandbox'],
    },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `PORT=${hqTestPort} BASE_PATH=/hq pnpm --filter @workspace/infinite-vibes-hq exec vite --config vite.config.ts --host 0.0.0.0 --mode test`,
    url: `http://127.0.0.1:${hqTestPort}/hq/`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
