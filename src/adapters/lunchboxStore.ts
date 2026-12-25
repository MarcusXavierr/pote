import { z } from "zod"
import { type Lunchbox, MAX_NAME_LENGTH } from "../core/domain/lunchbox.ts"
import type { LunchboxStore } from "../core/ports/LunchboxStore.ts"
import { savedPotSchema } from "./savedPotSchema.ts"
import { type GetStorage, savedValue } from "./savedValue.ts"

const lunchboxSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(MAX_NAME_LENGTH),
  meal: z.enum(["lunch", "dinner", "any"]),
  savedAt: z.iso.datetime(),
  lastUsedAt: z.iso.datetime().nullable(),
  pot: savedPotSchema,
}) satisfies z.ZodType<Lunchbox>

const hasId = (item: unknown, id: string) => z.object({ id: z.literal(id) }).safeParse(item).success

export function createLunchboxStore(getStorage?: GetStorage): LunchboxStore {
  // Each item is checked on its own, so that a damaged one does not hide the others (ADR-0010).
  const list = savedValue({
    key: "pote:lunchboxes",
    version: 1,
    schema: z.array(z.unknown()),
    getStorage,
  })

  // What writes gives the items back as they were stored, because a parsed one loses the fields that Zod does not know.
  return {
    async read() {
      const items = (await list.read()) ?? []
      const lunchboxes = items.flatMap((item) => lunchboxSchema.safeParse(item).data ?? [])
      return { lunchboxes, damaged: items.length - lunchboxes.length }
    },
    save(lunchbox) {
      return list.update((stored) => {
        const items = stored ?? []
        const index = items.findIndex((item) => hasId(item, lunchbox.id))
        return index === -1 ? [lunchbox, ...items] : items.with(index, lunchbox)
      })
    },
    async change(id, fields) {
      const isIt = (item: unknown) => lunchboxSchema.safeParse(item).data?.id === id
      let isThere = false as boolean
      const result = await list.update((stored) => {
        isThere = stored?.some(isIt) ?? false
        if (!stored || !isThere) return stored
        return stored.map((item) => (isIt(item) ? { ...(item as object), ...fields } : item))
      })
      return result === "saved" && !isThere ? "missing" : result
    },
    async remove(lunchbox) {
      const isIt = (item: unknown) => hasId(item, lunchbox.id)
      let removed: unknown[] = []
      const result = await list.update((stored) => {
        removed = stored?.filter(isIt) ?? []
        return removed.length === 0 ? stored : (stored?.filter((item) => !isIt(item)) ?? null)
      })
      if (result === "unreadable") return result
      const back = removed.length === 0 ? [lunchbox] : removed
      return () =>
        list.update((stored) => (stored?.some(isIt) ? stored : [...back, ...(stored ?? [])]))
    },
  }
}
