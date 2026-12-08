import { defineConfig } from '@playwright/test'

const port = process.env.PADDED_GRID_DEMO_PORT ?? '43139'
const baseURL = `http://127.0.0.1:${port}`

export default defineConfig({
  testMatch: 'specimens.spec.ts',
  globalTimeout: 150_000,
  reporter: 'list',
  outputDir: process.env.PADDED_GRID_DEMO_OUTPUT ?? 'test-results',
  use: { baseURL, viewport: { width: 680, height: 900 }, deviceScaleFactor: 1 },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: {
    command: 'bun run dev',
    url: baseURL,
    timeout: 20_000,
    reuseExistingServer: false,
  },
})
