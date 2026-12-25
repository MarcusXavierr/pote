import { z } from "zod"
import type { Goals } from "../core/domain/goals.ts"
import type { GoalsStore } from "../core/ports/GoalsStore.ts"
import { type GetStorage, savedValue } from "./savedValue.ts"

const amount = z.number().nonnegative()

const goalsSchema = z.object({
  dailyKcal: z.number().positive(),
  split: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("suggested"), meals: z.enum(["lunch", "dinner", "both"]) }),
    z.object({ kind: z.literal("typed"), lunch: amount, dinner: amount }),
  ]),
  macros: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("preset"),
      preset: z.enum(["balanced", "moreProtein", "fewerCarbs"]),
    }),
    z.object({ kind: z.literal("typed"), protein: amount, carbs: amount, fat: amount }),
  ]),
  fiber: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("suggested") }),
    z.object({ kind: z.literal("typed"), grams: amount }),
  ]),
}) satisfies z.ZodType<Goals>

export const createGoalsStore = (getStorage?: GetStorage): GoalsStore =>
  savedValue({ key: "pote:goals", version: 1, schema: goalsSchema, getStorage })
