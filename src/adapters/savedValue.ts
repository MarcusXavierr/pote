import { z } from "zod"

/** Gives the storage of the browser. Called on each read and save, because it may throw. */
export type GetStorage = () => Pick<Storage, "getItem" | "setItem">

type SavedValueOptions<T> = {
  key: string
  /** Raise it only when old data would be read wrongly. A new member in a union does not need it. */
  version: number
  schema: z.ZodType<T>
  getStorage?: GetStorage
}

/**
 * One value in Local Storage, as `{ "version": 1, "data": … }` under its own key.
 *
 * `read` gives `null` when the key does not exist, and rejects when the JSON, the version or the data
 * is not what it expects. It never writes, so what cannot be read stays there until the next `save`.
 */
export function savedValue<T>({
  key,
  version,
  schema,
  // The site is also built where there is no storage, so nothing may touch it before a read or a save.
  getStorage = () => localStorage,
}: SavedValueOptions<T>) {
  const envelope = z.object({ version: z.literal(version), data: schema })

  return {
    async read(): Promise<T | null> {
      const text = getStorage().getItem(key)
      return text === null ? null : envelope.parse(JSON.parse(text)).data
    },
    async save(data: T): Promise<void> {
      getStorage().setItem(key, JSON.stringify({ version, data }))
    },
  }
}
