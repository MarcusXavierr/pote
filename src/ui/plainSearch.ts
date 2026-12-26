/**
 * The query string for the router, which would read `12345e67` as a number, `a=1&a=2` as JSON, and write them back
 * changed. Here every value is a text, and one that repeats is a list of texts.
 */
export function parsePlainSearch(text: string): Record<string, string | string[]> {
  const params = new URLSearchParams(text)
  return Object.fromEntries(
    [...new Set(params.keys())].map((name) => {
      const [first = "", ...others] = params.getAll(name)
      return [name, others.length === 0 ? first : [first, ...others]]
    })
  )
}

/** The opposite, with the "?" when there is something. */
export function stringifyPlainSearch(search: Record<string, unknown>): string {
  const pairs = Object.entries(search)
    .filter(([, value]) => value !== undefined)
    .flatMap(([name, value]) => [value].flat().map((one) => [name, String(one)]))
  const text = new URLSearchParams(pairs).toString()
  return text && `?${text}`
}
