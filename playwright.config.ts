import { defineConfig, devices } from '@playwright/test'

// Same port as `npm run dev`: Vite allows one dev server per project, so a running one is reused
const PORT = 5181
const BUILT_PORT = 5182

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // The real engine needs its time on small machines
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, screenshot: 'only-on-failure' },
  projects: [
    // The finished page with its security policy, which the dev server does not have
    { name: 'built', testMatch: 'built.spec.ts', use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${BUILT_PORT}/schlagkraft/` } },
    { name: 'desktop', testIgnore: 'built.spec.ts', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } } },
    { name: 'mobile', testIgnore: 'built.spec.ts', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    {
      command: `npm run dev -- --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: `npx vite build && npx vite preview --base /schlagkraft/ --port ${BUILT_PORT} --strictPort`,
      url: `http://localhost:${BUILT_PORT}/schlagkraft/`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
})
