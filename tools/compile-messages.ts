// Generates src/paraglide from messages/*.json, for the type check and the unit tests. The Vite
// plugin does the same in dev and build. The Paraglide CLI does not accept urlPatterns.
import { compile } from "@inlang/paraglide-js"
import { paraglideOptions } from "../paraglide.config.ts"

await compile(paraglideOptions)
