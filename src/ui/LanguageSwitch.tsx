import { useHydrated, useLocation, useRouter } from "@tanstack/react-router"
import { m } from "../paraglide/messages.js"
import { getLocale, type Locale, locales, localizeHref } from "../paraglide/runtime.js"
import { useIsUnknownUrl } from "./useIsUnknownUrl"

// Each language shows its own name, so these are not messages.
const LANGUAGES: Record<Locale, { short: string; name: string }> = {
  "pt-BR": { short: "PT", name: "Português" },
  en: { short: "EN", name: "English" },
}

export function LanguageSwitch() {
  const { pathname } = useLocation()
  const { history } = useRouter()
  const hydrated = useHydrated()
  const isUnknownUrl = useIsUnknownUrl()

  // The prerendered HTML never has a query string, so the first render cannot have one either.
  // It comes from the history because useLocation parses values: the id 12345e67 becomes a number.
  const search = hydrated ? history.location.search : ""

  return (
    <nav
      aria-label={m.language_switch_label()}
      className="bg-surface-sunken flex gap-1 rounded-full p-1"
    >
      {locales.map((locale) => (
        // A plain link, because each language is another document (ADR-0007).
        <a
          key={locale}
          href={
            isUnknownUrl
              ? localizeHref("/", { locale })
              : localizeHref(pathname, { locale }) + search
          }
          hrefLang={locale}
          lang={locale}
          aria-label={LANGUAGES[locale].name}
          aria-current={!isUnknownUrl && locale === getLocale() ? "true" : undefined}
          className="text-label text-ink-muted aria-[current=true]:bg-surface aria-[current=true]:text-ink flex min-h-11 min-w-15 items-center justify-center rounded-full transition-colors aria-[current=true]:shadow-sm"
        >
          {LANGUAGES[locale].short}
        </a>
      ))}
    </nav>
  )
}
