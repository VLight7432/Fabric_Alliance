const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  use: {
    baseURL: process.env.E2E_URL || 'http://localhost:50907',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    ...devices['Desktop Chrome'],
  },
  webServer: {
    command: 'npx serve . -p 50907',
    url: 'http://localhost:50907',
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
