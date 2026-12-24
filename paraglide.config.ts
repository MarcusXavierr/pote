import type { CompilerOptions } from "@inlang/paraglide-js"
import type { FileRoutesByTo } from "./src/routeTree.gen.ts"

// One English URL per page. A new route without one fails the type check.
export const ENGLISH_PATHS = {
  "/": "/en",
  "/marmitas": "/en/lunchboxes",
  "/metas": "/en/goals",
} satisfies Record<Exclude<keyof FileRoutesByTo, "/$">, string>

export const paraglideOptions = {
  project: "./project.inlang",
  outdir: "./src/paraglide",
  outputStructure: "message-modules",
  emitTsDeclarations: true,
  // The URL alone decides the language (ADR-0007): no cookie, no browser language.
  strategy: ["url", "baseLocale"],
  // The prerender asks for /en/; without this the English pages come out in Portuguese.
  trailingSlash: "never",
  urlPatterns: Object.entries(ENGLISH_PATHS).map(([path, english]) => ({
    pattern: path,
    localized: [
      ["pt-BR", path],
      ["en", english],
    ] as [string, string][],
  })),
} satisfies CompilerOptions
