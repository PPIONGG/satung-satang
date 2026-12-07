import { defineConfig, devices } from '@playwright/test';
import { API_PORT, assertBrowserTestDatabase, E2E_DATABASE_URL, WEB_PORT } from './support/e2e-env';

assertBrowserTestDatabase(E2E_DATABASE_URL);

export default defineConfig({
  testDir: 'tests',
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: 'retain-on-failure',
    contextOptions: { reducedMotion: 'reduce' },
  },
  projects: [
    { name: 'iphone-webkit', use: { ...devices['iPhone 13'] }, testIgnore: 'layout.spec.ts' },
    { name: 'desktop-webkit', use: { ...devices['Desktop Safari'] }, testMatch: 'layout.spec.ts' },
  ],
  webServer: [
    {
      command: 'node support/prepare-database.mjs && pnpm --dir ../api build && node ../api/dist/main.js',
      port: API_PORT,
      env: { DATABASE_URL: E2E_DATABASE_URL, PORT: String(API_PORT), SESSION_COOKIE_SECURE: 'false' },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: [
        'pnpm --dir ../web build',
        'rm -rf ../web/.next/standalone/web/.next/static',
        'cp -R ../web/.next/static ../web/.next/standalone/web/.next/static',
        'node ../web/.next/standalone/web/server.js',
      ].join(' && '),
      port: WEB_PORT,
      env: {
        API_URL: `http://localhost:${API_PORT}`,
        PORT: String(WEB_PORT),
        HOSTNAME: 'localhost',
        NEXT_TELEMETRY_DISABLED: '1',
      },
      reuseExistingServer: false,
      timeout: 240_000,
    },
  ],
});
