import type { SavedPot } from "../domain/potEditor.ts"

/** The pot being edited, so that a reload does not lose it. */
export interface PotDraftStore {
  /**
   * `null` when nothing was ever saved. Rejects when there is something it cannot read, which stays
   * stored until the next save.
   */
  read(): Promise<SavedPot | null>
  /** Replaces what is saved, even what could not be read. Rejects when it cannot save. */
  save(pot: SavedPot): Promise<void>
}
