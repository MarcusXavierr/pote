import { paraglideVitePlugin } from "@inlang/paraglide-js"
import tailwindcss from "@tailwindcss/vite"
import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import viteReact from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import { ENGLISH_PATHS, paraglideOptions } from "./paraglide.config.ts"

export default defineConfig({
  server: { port: 3000 },
  plugins: [
    paraglideVitePlugin(paraglideOptions),
    tailwindcss(),
    tanstackStart({
      prerender: { enabled: true },
      pages: [
        // Start only finds the Portuguese paths by itself.
        ...Object.values(ENGLISH_PATHS).map((path) => ({ path, prerender: { enabled: true } })),
        // CloudFront answers unknown URLs with this file.
        { path: "/404", prerender: { enabled: true, outputPath: "/404.html" } },
      ],
    }),
    // Must come after the Start plugin.
    viteReact(),
  ],
})
