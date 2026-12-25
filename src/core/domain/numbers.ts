import type { Locale } from "./locale.ts"

const DECIMAL_SEPARATORS: Record<Locale, string> = { "pt-BR": ",", en: "." }

/**
 * At most `decimals` places, no trailing zeros and no thousands separator: (41.6, "pt-BR", 1) → "41,6";
 * (2100, "en") → "2100".
 */
export function formatNumber(value: number, locale: Locale, decimals = 0): string {
  return new Intl.NumberFormat(locale, {
    maximumFractionDigits: decimals,
    useGrouping: false,
  }).format(value)
}

/**
 * What a person typed, or undefined when it is not a number in this locale. It never guesses: "41.6" and
 * "2.100" in pt-BR are undefined. The range, such as "above zero", is up to the caller.
 */
export function parseNumber(text: string, locale: Locale): number | undefined {
  const separator = DECIMAL_SEPARATORS[locale]
  const typed = text.trim()
  if (!new RegExp(`^-?\\d+([${separator}]\\d+)?$`).test(typed)) return undefined
  return Number(typed.replace(separator, "."))
}
