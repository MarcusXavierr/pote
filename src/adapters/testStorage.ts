/** What the adapters use of the browser's storage, with one value in it. */
export function createStorage(key: string, stored?: string) {
  const values = new Map<string, string>()
  if (stored !== undefined) values.set(key, stored)
  return {
    getItem: (name: string) => values.get(name) ?? null,
    setItem: (name: string, value: string) => {
      values.set(name, value)
    },
  }
}
