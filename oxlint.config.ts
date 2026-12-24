import { defineConfig, type OxlintConfig } from "oxlint"

const FRAMEWORKS = [
  "react",
  "react/*",
  "react-dom",
  "react-dom/*",
  "motion",
  "motion/*",
  "@tanstack/*",
]
const COMPOSITION_ROOT = ["**/router", "**/router.tsx", "**/routeTree.gen", "**/routeTree.gen.ts"]
const layer = (name: string) => [`**/${name}`, `**/${name}/**`]

const forbid = (group: string[], message: string): OxlintConfig["rules"] => ({
  "no-restricted-imports": ["error", { patterns: [{ group, message }] }],
})

const OUTSIDE_CORE = [
  ...FRAMEWORKS,
  "node:*",
  ...COMPOSITION_ROOT,
  ...layer("adapters"),
  ...layer("ui"),
  ...layer("routes"),
  ...layer("paraglide"),
]

// Layer boundaries from ADR-0002. When several overrides match a file, the last one wins.
export default defineConfig({
  plugins: ["eslint", "typescript", "unicorn", "oxc", "react", "jsx-a11y", "import"],
  categories: { correctness: "error", suspicious: "error" },
  rules: {
    "react/react-in-jsx-scope": "off",
    "import/no-unassigned-import": "off",
    "typescript/no-explicit-any": "error",
  },
  ignorePatterns: ["dist", "src/routeTree.gen.ts", "src/paraglide"],
  overrides: [
    {
      files: ["src/core/**"],
      rules: {
        ...forbid(OUTSIDE_CORE, "core is plain TypeScript and knows no outer layer (ADR-0002)."),
        "no-restricted-globals": [
          "error",
          {
            globals: [
              "window",
              "document",
              "navigator",
              "localStorage",
              "sessionStorage",
              "indexedDB",
              "fetch",
            ],
            checkGlobalObject: true,
          },
        ],
      },
    },
    {
      files: ["src/core/domain/**"],
      rules: forbid([...OUTSIDE_CORE, ...layer("ports")], "domain imports only domain (ADR-0002)."),
    },
    {
      files: ["src/core/**/*.test.ts"],
      rules: forbid(
        OUTSIDE_CORE.filter((pattern) => pattern !== "node:*"),
        "core tests run on node --test, with no framework (ADR-0002)."
      ),
    },
    {
      files: ["src/adapters/**"],
      rules: forbid(
        [
          ...FRAMEWORKS,
          ...COMPOSITION_ROOT,
          ...layer("ui"),
          ...layer("routes"),
          ...layer("paraglide"),
        ],
        "adapters import only core (ADR-0002)."
      ),
    },
    {
      files: ["src/ui/**"],
      rules: forbid(
        [...COMPOSITION_ROOT, ...layer("adapters"), ...layer("routes")],
        "ui talks to ports; src/router.tsx picks the adapters (ADR-0002)."
      ),
    },
    {
      files: ["src/routes/**"],
      rules: forbid(
        [...COMPOSITION_ROOT, ...layer("adapters")],
        "routes talk to ports; src/router.tsx picks the adapters (ADR-0002)."
      ),
    },
  ],
})
