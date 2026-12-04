import { defineConfig, devices } from '@playwright/test';

// Smoke test against the production build (with its Content Security Policy) served by `vite preview`.
export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:4174/bed-state-forecaster/',
    timezoneId: 'Europe/London',
    locale: 'en-GB',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run build && npx vite preview --port 4174 --strictPort',
    url: 'http://localhost:4174/bed-state-forecaster/',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
