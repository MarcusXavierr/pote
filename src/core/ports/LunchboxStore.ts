import type { Lunchbox } from "../domain/lunchbox.ts"

/** Puts a removed lunchbox back as it was stored. It never replaces one that is there again. The rest is as in `save`. */
export type PutBack = () => Promise<"saved" | "unreadable">

export interface LunchboxStore {
  /**
   * In the order stored. `damaged` counts the ones it cannot read, which stay stored. Rejects when it cannot read
   * the whole list.
   */
  read(): Promise<{ lunchboxes: Lunchbox[]; damaged: number }>
  /**
   * Puts it first, or in the place of the one with the same id. The others stay as they are, damaged ones
   * too. "unreadable" means that nothing was saved, because the whole list cannot be read. Rejects when the
   * browser refuses to save.
   */
  save(lunchbox: Lunchbox): Promise<"saved" | "unreadable">
  /**
   * Changes only these fields of the stored one, and nothing else of the list. "missing" means that it is not
   * there, or that it cannot be read. The rest is as in `save`.
   */
  change(
    id: string,
    fields: Partial<Omit<Lunchbox, "id" | "savedAt">>
  ): Promise<"saved" | "unreadable" | "missing">
  /**
   * Takes out the one with this id, which another tab can have changed: what comes back is the stored one. One that is
   * not there counts as removed, and then the given one comes back. The rest is as in `save`.
   */
  remove(lunchbox: Lunchbox): Promise<PutBack | "unreadable">
}
