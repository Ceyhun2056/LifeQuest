import { defineConfig, devices } from '@playwright/test'

const apiOrigin = process.env.LIFEQUEST_API_ORIGIN || 'http://127.0.0.1:8000'
const chromiumExecutable = process.env.LIFEQUEST_TEST_CHROMIUM

export default defineConfig({
  testDir: './tests',
  use: {
    baseURL: 'http://127.0.0.1:5177',
    trace: 'retain-on-failure',
    launchOptions: chromiumExecutable ? { executablePath: chromiumExecutable } : {},
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'], browserName: 'chromium' } },
  ],
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 5177 --strictPort',
    url: 'http://127.0.0.1:5177',
    env: { LIFEQUEST_API_ORIGIN: apiOrigin, LIFEQUEST_LIVE_DRAFTS: 'false' },
  },
})
