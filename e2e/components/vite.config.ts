import tailwindcss from "@tailwindcss/vite"
import viteReact from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// Serves the page that shows every shared component to Playwright. It is never part of the site.
export default defineConfig({
  // Its own cache, so it can run next to `npm run dev`.
  cacheDir: "node_modules/.vite-components",
  plugins: [tailwindcss(), viteReact()],
  server: { port: 4174, strictPort: true },
})
