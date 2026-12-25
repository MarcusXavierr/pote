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

export function createLunchboxStore(getStorage?: GetStorage): LunchboxStore {
  // Each item is checked on its own, so that a damaged one does not hide the others (ADR-0010).
  const list = savedValue({
    key: "pote:lunchboxes",
    version: 1,
    schema: z.array(z.unknown()),
    getStorage,
  })

  return {
    async read() {
      const items = (await list.read()) ?? []
      const lunchboxes = items.flatMap((item) => lunchboxSchema.safeParse(item).data ?? [])
      return { lunchboxes, damaged: items.length - lunchboxes.length }
    },
    save(lunchbox) {
      const sameId = z.object({ id: z.literal(lunchbox.id) })
      // The items go back as they were stored, because a parsed one loses the fields that Zod does not know.
      return list.update((stored) => {
        const items = stored ?? []
        const index = items.findIndex((item) => sameId.safeParse(item).success)
        return index === -1 ? [lunchbox, ...items] : items.with(index, lunchbox)
      })
    },
  }
}
