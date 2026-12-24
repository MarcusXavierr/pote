import { m } from "../paraglide/messages.js"
import { baseLocale, type Locale, locales, localizeHref } from "../paraglide/runtime.js"
import { PageIntro } from "./PageIntro"

// One 404.html answers every unknown URL, so it speaks all the languages at once.
export function NotFound() {
  return locales.map((locale) => {
    const title = m.not_found_title({}, { locale })
    return locale === baseLocale ? (
      <section key={locale} lang={locale}>
        <PageIntro title={title}>
          <NotFoundText locale={locale} />
        </PageIntro>
      </section>
    ) : (
      <section key={locale} lang={locale} className="mt-8">
        <h2 className="text-section">{title}</h2>
        <p className="text-ink-muted mt-2 max-w-[40em]">
          <NotFoundText locale={locale} />
        </p>
      </section>
    )
  })
}

function NotFoundText({ locale }: { locale: Locale }) {
  return (
    <>
      {m.not_found_body({}, { locale })}{" "}
      <a
        href={localizeHref("/", { locale })}
        className="text-brand-strong hover:text-brand-deep underline"
      >
        {m.not_found_link({}, { locale })}
      </a>
    </>
  )
}
