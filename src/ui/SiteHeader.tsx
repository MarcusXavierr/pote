import { Link, linkOptions } from "@tanstack/react-router"

const NAV = linkOptions([
  { to: "/", label: "Montar" },
  { to: "/marmitas", label: "Minhas marmitas" },
  { to: "/metas", label: "Metas" },
])

export function SiteHeader() {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <Link to="/" className="flex items-center gap-2.5">
        <img src="/favicon.svg" alt="" width={42} height={42} />
        <span className="text-wordmark">
          pote<span className="text-brand">.</span>
        </span>
      </Link>
      <nav
        aria-label="Principal"
        className="bg-surface-sunken flex w-full gap-1 rounded-full p-1 sm:w-auto"
      >
        {NAV.map(({ to, label }) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact: true, includeSearch: false }}
            className="text-label text-ink-muted aria-[current=page]:bg-surface aria-[current=page]:text-ink flex min-h-11 flex-1 items-center justify-center rounded-full px-2 whitespace-nowrap transition-colors aria-[current=page]:shadow-sm sm:px-4"
          >
            {label}
          </Link>
        ))}
      </nav>
    </header>
  )
}
