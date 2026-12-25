import { m } from "../paraglide/messages.js"
import { usePorts } from "./ports"

/** The credit that the sources of the food values ask for. It never waits for the foods. */
export function SiteFooter() {
  const { foodCatalog } = usePorts()
  return (
    <footer className="border-line text-micro text-ink-muted border-t-2 pt-4">
      <p>{m.footer_sources()}</p>
      <ul className="mt-1 flex flex-col gap-1">
        {foodCatalog.sources.map((source) => (
          <li key={source}>{source}</li>
        ))}
      </ul>
    </footer>
  )
}
