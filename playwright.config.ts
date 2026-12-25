import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  reporter: [['list']],
  timeout: 60000,
  use: { baseURL: 'http://127.0.0.1:3600', channel: 'chrome', headless: true, locale: 'vi-VN' },
});
