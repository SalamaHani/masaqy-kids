import { defineConfig } from '@playwright/test';

/**
 * End-to-end tests through the real stack: browser → Next.js → gateway → services → Postgres/Mailpit,
 * with the local Moyasar test stub standing in for the payment provider.
 * Needs the Docker infra running (pnpm infra:up) and the services built (pnpm build).
 * Uses the installed Google Chrome, so no browser download is needed.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  fullyParallel: false,
  // one browser at a time: the tests share one local stack and its rate limits
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:3100',
    channel: 'chrome',
    locale: 'ar-SA',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'pnpm --filter @masaqy/identity start:local',
      url: 'http://localhost:4001/health/live',
      reuseExistingServer: true,
      timeout: 60_000,
    },
    {
      command: 'pnpm --filter @masaqy/catalog-lms start:local',
      url: 'http://localhost:4002/health/live',
      reuseExistingServer: true,
      timeout: 60_000,
    },
    {
      command: 'pnpm --filter @masaqy/billing start:local',
      url: 'http://localhost:4003/health/live',
      reuseExistingServer: true,
      timeout: 60_000,
    },
    {
      // the local Moyasar stand-in (no real payments; see tools/moyasar-stub)
      command: 'pnpm --dir ../.. moyasar:stub',
      url: 'http://localhost:4099/health',
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      // the local stand-in for OpenAI's image API (coloring books; see tools/image-ai-stub)
      command: 'pnpm --dir ../.. image-ai:stub',
      url: 'http://localhost:4098/health',
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      command: 'pnpm --filter @masaqy/gateway start:local',
      url: 'http://localhost:4000/health/live',
      reuseExistingServer: true,
      timeout: 60_000,
    },
    {
      command: 'pnpm start',
      url: 'http://localhost:3100/ar',
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
});
