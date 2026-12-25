import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  reporter: [['list']],
  timeout: 90000,
  use: { baseURL: 'http://127.0.0.1:3601', channel: 'chrome', headless: true, locale: 'vi-VN' },
  webServer: { command: 'node_modules/.bin/tsx scripts/e2e-server.ts', url: 'http://127.0.0.1:3601/api/v1/health', timeout: 120000, reuseExistingServer: false, gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 } },
});
