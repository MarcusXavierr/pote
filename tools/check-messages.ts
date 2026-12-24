// Fails when a text exists in one language and is missing or empty in another. Paraglide would
// only show the Portuguese text in its place. Takes another messages folder as an argument.
import { readFileSync } from "node:fs"
import { join } from "node:path"
import settings from "../project.inlang/settings.json" with { type: "json" }

const directory = process.argv[2] ?? join(import.meta.dirname, "../messages")

const catalogs = settings.locales.map((locale) => {
  const file = `${locale}.json`
  const { $schema: _, ...messages } = JSON.parse(readFileSync(join(directory, file), "utf8"))
  return { file, messages: messages as Record<string, unknown> }
})
const names = new Set(catalogs.flatMap(({ messages }) => Object.keys(messages)))

for (const { file, messages } of catalogs) {
  for (const name of names) {
    const text = messages[name]
    // A list holds plural variants. Paraglide reads a nested object as messages with other names.
    const isMissing = typeof text !== "string" && !Array.isArray(text)
    const isEmpty = typeof text === "string" && text.trim() === ""
    if (!isMissing && !isEmpty) continue
    console.error(`messages/${file}: ${isMissing ? "missing" : "empty"} "${name}"`)
    process.exitCode = 1
  }
}
