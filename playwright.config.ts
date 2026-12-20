import { defineConfig, devices } from "@playwright/test";

/** E2E contra o build real (Worker no workerd local) + Postgres + Mercado Pago falso. */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: "http://localhost:4321",
    trace: "retain-on-failure",
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "celular", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    { command: "node tests/e2e/mercadopago-falso.mjs", url: "http://localhost:4010/saude", reuseExistingServer: !process.env.CI },
    { command: "npx astro preview --port 4321 --ignore-lock", url: "http://localhost:4321/api/saude", reuseExistingServer: !process.env.CI, timeout: 120_000 },
  ],
});
