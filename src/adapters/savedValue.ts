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
 *
 * `update` is for a list, where a `save` over what cannot be read would erase all of it (ADR-0010). Then it
 * changes nothing and gives "unreadable". It reads and writes in one step, so two in a row lose nothing. A change
 * that gives the same data back writes nothing.
 */
export function savedValue<T>({
  key,
  version,
  schema,
  // The site is also built where there is no storage, so nothing may touch it before a read or a save.
  getStorage = () => localStorage,
}: SavedValueOptions<T>) {
  const envelope = z.object({ version: z.literal(version), data: schema })
  const parse = (text: string | null) =>
    text === null ? null : envelope.parse(JSON.parse(text)).data
  const write = (data: T) => getStorage().setItem(key, JSON.stringify({ version, data }))

  return {
    async read(): Promise<T | null> {
      return parse(getStorage().getItem(key))
    },
    async save(data: T): Promise<void> {
      write(data)
    },
    async update(change: (data: T | null) => T | null): Promise<"saved" | "unreadable"> {
      // Outside the `try`, because a storage that refuses is not a list that cannot be read.
      const text = getStorage().getItem(key)
      let data: T | null
      try {
        data = parse(text)
      } catch {
        return "unreadable"
      }
      // No `await` since the read, or another save could enter in the middle.
      const changed = change(data)
      if (changed !== null && changed !== data) write(changed)
      return "saved"
    },
  }
}
