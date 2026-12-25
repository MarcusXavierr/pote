import { z } from "zod"
import type { SavedPot } from "../core/domain/potEditor.ts"

const amount = z.number().nonnegative()

/** The pot as the draft and each lunchbox keep it. */
export const savedPotSchema = z.object({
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
