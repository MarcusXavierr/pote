import type { PotDraftStore } from "../core/ports/PotDraftStore.ts"
import { savedPotSchema } from "./savedPotSchema.ts"
import { type GetStorage, savedValue } from "./savedValue.ts"

export const createPotDraftStore = (getStorage?: GetStorage): PotDraftStore =>
  savedValue({ key: "pote:draft", version: 1, schema: savedPotSchema, getStorage })
