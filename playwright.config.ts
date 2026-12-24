import { defineConfig, devices } from "@playwright/test"

const baseURL = "http://localhost:4173"

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: devices["Desktop Chrome"] },
    { name: "mobile", use: devices["Pixel 7"] },
  ],
  webServer: [
    {
      command: "npm run build && npm run serve",
      url: baseURL,
      reuseExistingServer: false,
    },
    {
      command: "npx vite --config e2e/components/vite.config.ts",
      url: "http://localhost:4174/e2e/components/index.html",
      reuseExistingServer: false,
    },
  ],
})
