import type { Lunchbox } from "../domain/lunchbox.ts"

export interface LunchboxStore {
  /**
   * Newest first. `damaged` counts the ones it cannot read, which stay stored. Rejects when it cannot read
   * the whole list.
   */
  read(): Promise<{ lunchboxes: Lunchbox[]; damaged: number }>
  /**
   * Puts it first, or in the place of the one with the same id. The others stay as they are, damaged ones
   * too. "unreadable" means that nothing was saved, because the whole list cannot be read. Rejects when the
   * browser refuses to save.
   */
  save(lunchbox: Lunchbox): Promise<"saved" | "unreadable">
}
