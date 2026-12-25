import { z } from "zod"
import type { PotDraftStore } from "../core/ports/PotDraftStore.ts"
import { savedPotSchema } from "./savedPotSchema.ts"
import { type GetStorage, savedValue } from "./savedValue.ts"

// Not in `savedPotSchema`, which the lunchboxes use too. Older drafts do not have it.
const savedDraftSchema = savedPotSchema.extend({ lunchboxId: z.string().optional() })

export const createPotDraftStore = (getStorage?: GetStorage): PotDraftStore =>
  savedValue({ key: "pote:draft", version: 1, schema: savedDraftSchema, getStorage })
