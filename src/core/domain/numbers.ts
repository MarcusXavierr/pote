export type NumberLocale = "pt-BR" | "en"

const SEPARATORS = {
  "pt-BR": { group: ".", decimal: "," },
  en: { group: ",", decimal: "." },
} satisfies Record<NumberLocale, { group: string; decimal: string }>

/** At most `decimals` places, no trailing zeros: (41.6, "pt-BR", 1) → "41,6"; (2100, "en") → "2,100". */
export function formatNumber(value: number, locale: NumberLocale, decimals = 0): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: decimals }).format(value)
}

/**
 * What a person typed, or undefined when it is not a number in this locale. "2.100" in pt-BR → 2100.
 * It never guesses: "41.6" and "0.500" in pt-BR are undefined. The range, such as "above zero", is up to the caller.
 */
export function parseNumber(text: string, locale: NumberLocale): number | undefined {
  const { group, decimal } = SEPARATORS[locale]
  const typed = text.trim()
  const pattern = new RegExp(`^-?([1-9]\\d{0,2}([${group}]\\d{3})+|\\d+)([${decimal}]\\d+)?$`)
  if (!pattern.test(typed)) return undefined
  return Number(typed.replaceAll(group, "").replace(decimal, "."))
}
