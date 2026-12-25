import type { Lunchbox } from "../../core/domain/lunchbox"
import type { LunchboxStore } from "../../core/ports/LunchboxStore"
import { createSaved } from "../pot/testBuilder"
import { BEANS, CHICKEN, RICE } from "../pot/testFoods"

/** Keeps them in memory, in the order stored. */
export function createLunchboxes(...stored: Lunchbox[]): LunchboxStore & { saved: Lunchbox[] } {
  const saved = [...stored]
  return {
    saved,
    read: async () => ({ lunchboxes: [...saved], damaged: 0 }),
    save: async (lunchbox) => {
      const index = saved.findIndex(({ id }) => id === lunchbox.id)
      saved.splice(Math.max(index, 0), index === -1 ? 0 : 1, lunchbox)
      return "saved"
    },
    change: async (id, fields) => {
      const index = saved.findIndex((lunchbox) => lunchbox.id === id)
      const [found] = saved.slice(index)
      if (index === -1 || !found) return "missing"
      saved[index] = { ...found, ...fields }
      return "saved"
    },
    remove: async (lunchbox) => {
      const index = saved.findIndex(({ id }) => id === lunchbox.id)
      const [removed = lunchbox] = index === -1 ? [] : saved.splice(index, 1)
      return async () => {
        if (!saved.some(({ id }) => id === removed.id)) saved.unshift(removed)
        return "saved"
      }
    },
  }
}

/** The three foods of most tests, at 560 kcal. Their rounded grams have 561. */
export const THREE_POT = {
  ...createSaved([
    [BEANS, 135.9],
    [RICE, 242.8],
    [CHICKEN, 92.2],
  ]),
  kcal: 560,
  kcalTyped: true,
}

export const createLunchbox = (lunchbox: Partial<Lunchbox> = {}): Lunchbox => ({
  id: "test",
  name: "Frango com arroz",
  meal: "lunch",
  savedAt: "2026-12-25T12:00:00.000Z",
  lastUsedAt: null,
  pot: THREE_POT,
  ...lunchbox,
})
