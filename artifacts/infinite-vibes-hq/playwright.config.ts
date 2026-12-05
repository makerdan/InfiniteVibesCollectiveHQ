import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

const localChromium = '/repl/tools/bin/chromium';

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
});
