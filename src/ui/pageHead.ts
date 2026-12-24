import { baseLocale, type Locale, locales, localizeHref } from "../paraglide/runtime.js"

const SITE_ORIGIN = "https://pote.prinplup.dev"

export function pageHead({
  path,
  title,
  description,
}: {
  path: string
  title: string
  description: string
}) {
  const alternate = (hrefLang: string, locale: Locale) => ({
    rel: "alternate",
    hrefLang,
    href: SITE_ORIGIN + localizeHref(path, { locale }),
  })

  return {
    meta: [{ title }, { name: "description", content: description }],
    links: [
      ...locales.map((locale) => alternate(locale, locale)),
      alternate("x-default", baseLocale),
    ],
  }
}
