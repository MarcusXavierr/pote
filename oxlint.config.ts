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

const STORAGE = ["localStorage", "sessionStorage", "indexedDB"]
const noStorage: OxlintConfig["rules"] = {
  "no-restricted-globals": [
    "error",
    {
      globals: STORAGE.map((name) => ({
        name,
        message: "Only adapters touch storage (ADR-0003).",
      })),
      checkGlobalObject: true,
    },
  ],
}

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
  options: { typeAware: true, reportUnusedDisableDirectives: "error" },
  jsPlugins: ["./tools/lint/design.ts"],
  rules: {
    "react/react-in-jsx-scope": "off",
    "import/no-unassigned-import": "off",

    // Simple interfaces and shallow nesting. No length limit on purpose: see AGENTS.md, Design.
    "design/no-pass-through": "error",
    "max-params": ["error", 4],
    "max-depth": ["error", 4],
    "no-nested-ternary": "error",
    "import/no-cycle": "error",

    // Ways to silence the type checker, and checks for states the types rule out.
    "typescript/no-explicit-any": "error",
    "typescript/no-non-null-assertion": "error",
    "typescript/ban-ts-comment": "error",
    "typescript/no-unnecessary-condition": "error",
    "typescript/no-unsafe-argument": "error",
    "typescript/no-unsafe-assignment": "error",
    "typescript/no-unsafe-call": "error",
    "typescript/no-unsafe-member-access": "error",
    "typescript/no-unsafe-return": "error",
    // Async event handlers are normal in React.
    "typescript/no-misused-promises": ["error", { checksVoidReturn: { attributes: false } }],
    // The compiler already catches a missing return. This also rejects exhaustive switches.
    "typescript/consistent-return": "off",
    // node:test tracks the promise that test() returns.
    "typescript/no-floating-promises": [
      "error",
      {
        allowForKnownSafeCalls: [
          { from: "package", package: "node:test", name: ["test", "it", "describe", "suite"] },
        ],
      },
    ],
    "typescript/switch-exhaustiveness-check": "error",

    // Leftovers.
    "no-empty": "error",
    "no-console": "error",
    "no-warning-comments": "error",
    "react/no-array-index-key": "error",
    "unicorn/no-abusive-eslint-disable": "error",

    // Strings that become markup or code.
    "react/no-danger": "error",
    "no-new-func": "error",
    "no-script-url": "error",
    "no-restricted-properties": [
      "error",
      ...["innerHTML", "outerHTML", "insertAdjacentHTML"].map((property) => ({
        property,
        message: "Render with React: this skips its escaping.",
      })),
    ],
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
      rules: {
        ...forbid(
          [
            ...FRAMEWORKS,
            ...COMPOSITION_ROOT,
            ...layer("ui"),
            ...layer("routes"),
            ...layer("paraglide"),
          ],
          "adapters import only core (ADR-0002)."
        ),
        // JSON from outside gets its type here.
        "typescript/no-unsafe-type-assertion": "off",
      },
    },
    {
      files: ["src/ui/**"],
      rules: {
        ...forbid(
          [...COMPOSITION_ROOT, ...layer("adapters"), ...layer("routes")],
          "ui talks to ports; src/router.tsx picks the adapters (ADR-0002)."
        ),
        ...noStorage,
      },
    },
    {
      files: ["src/routes/**"],
      rules: {
        ...forbid(
          [...COMPOSITION_ROOT, ...layer("adapters")],
          "routes talk to ports; src/router.tsx picks the adapters (ADR-0002)."
        ),
        ...noStorage,
      },
    },
    { files: ["tools/**"], rules: { "no-console": "off" } },
    {
      // Plain JavaScript for CloudFront Functions, with no types to check.
      files: ["infra/**"],
      rules: {
        "typescript/no-unsafe-assignment": "off",
        "typescript/no-unsafe-call": "off",
        "typescript/no-unsafe-member-access": "off",
        "typescript/no-unsafe-return": "off",
      },
    },
  ],
})
