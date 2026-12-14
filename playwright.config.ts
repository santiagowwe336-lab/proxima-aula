import { defineConfig, devices } from '@playwright/test';

// Roda contra o servidor local de teste (scripts/servidor-local.mjs), que imita o Supabase sobre o Postgres local.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 180_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_URL ?? 'http://localhost:54321',
    acceptDownloads: true,
    screenshot: 'only-on-failure',
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : {},
  },
  projects: [{ name: 'chrome', use: { ...devices['Desktop Chrome'], viewport: { width: 1360, height: 900 } } }],
});
