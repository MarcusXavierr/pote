import { Link, linkOptions } from "@tanstack/react-router"
import { m } from "../paraglide/messages.js"
import { LanguageSwitch } from "./LanguageSwitch"

// Holds the message functions, not their texts: the language is only known while rendering.
const NAV = linkOptions([
  { to: "/", label: m.nav_builder },
  { to: "/marmitas", label: m.nav_lunchboxes },
  { to: "/metas", label: m.nav_goals },
])

export function SiteHeader() {
  return (
    <header className="flex flex-wrap items-center gap-4 sm:gap-3">
      <Link to="/" className="me-auto flex items-center gap-2.5">
        <img src="/favicon.svg" alt="" width={42} height={42} />
        <span className="text-wordmark">
          pote<span className="text-brand">.</span>
        </span>
      </Link>
      <nav
        aria-label={m.menu_label()}
        className="bg-surface-sunken order-last flex w-full gap-1 rounded-full p-1 sm:order-none sm:w-auto"
      >
        {NAV.map(({ to, label }) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact: true, includeSearch: false }}
            className="text-label text-ink-muted aria-[current=page]:bg-surface aria-[current=page]:text-ink flex min-h-11 flex-1 items-center justify-center rounded-full px-2 whitespace-nowrap transition-colors aria-[current=page]:shadow-sm sm:px-4"
          >
            {label()}
          </Link>
        ))}
      </nav>
      <LanguageSwitch />
    </header>
  )
}
