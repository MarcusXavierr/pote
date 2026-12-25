import { z } from "zod"
import type { SavedPot } from "../core/domain/potEditor.ts"
import type { PotDraftStore } from "../core/ports/PotDraftStore.ts"
import { type GetStorage, savedValue } from "./savedValue.ts"

const amount = z.number().nonnegative()

const potSchema = z.object({
  kcal: z.number().int().positive(),
  kcalTyped: z.boolean(),
  proteinPerKcal: amount,
  foods: z.array(
    z.object({
      id: z.string(),
      grams: amount,
      locked: z.boolean(),
      moved: z.boolean(),
      base: amount,
    })
  ),
}) satisfies z.ZodType<SavedPot>

export const createPotDraftStore = (getStorage?: GetStorage): PotDraftStore =>
  savedValue({ key: "pote:draft", version: 1, schema: potSchema, getStorage })
