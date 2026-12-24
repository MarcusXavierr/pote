import { devices } from "@playwright/test"
import tailwindcss from "@tailwindcss/vite"
import viteReact from "@vitejs/plugin-react"
import { playwright } from "@vitest/browser-playwright"
import { defineConfig } from "vitest/config"

export default defineConfig({
  plugins: [tailwindcss(), viteReact()],
  test: {
    // `.test.ts` files run on `node --test` instead.
    include: ["src/**/*.test.tsx"],
    setupFiles: ["src/ui/testSetup.ts"],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      // The sizes of playwright.config.ts.
      instances: [
        { browser: "chromium", name: "desktop", viewport: devices["Desktop Chrome"].viewport },
        { browser: "chromium", name: "mobile", viewport: devices["Pixel 7"].viewport },
      ],
    },
  },
})
