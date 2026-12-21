import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:8787',
    channel: process.platform === 'win32' ? 'msedge' : undefined,
    viewport: { width: 1366, height: 768 },
    screenshot: 'only-on-failure',
    reducedMotion: 'reduce',
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:8787',
    reuseExistingServer: true,
    timeout: 90000,
  },
})
