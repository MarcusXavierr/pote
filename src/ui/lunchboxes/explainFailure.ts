import type { LunchboxStore } from "../../core/ports/LunchboxStore"
import { m } from "../../paraglide/messages.js"

type Change = ReturnType<LunchboxStore["save" | "change"]>

/** Why nothing was saved, for a toast. "refused" is a store that rejected. */
export const describeFailure = (failure: "refused" | "unreadable"): string =>
  failure === "refused" ? m.save_failed() : m.lunchboxes_unreadable()

/** Waits for a change in the store and says why nothing was saved, for a toast. Undefined when it went well. */
export async function explainFailure(change: Change): Promise<string | undefined> {
  const result = await change.catch(() => "refused" as const)
  return result === "refused" || result === "unreadable" ? describeFailure(result) : undefined
}
