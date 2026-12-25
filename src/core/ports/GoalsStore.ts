import type { Goals } from "../domain/goals.ts"

export interface GoalsStore {
  /**
   * `null` when nothing was ever saved. Rejects when there is something it cannot read, which stays
   * stored until the next save.
   */
  read(): Promise<Goals | null>
  /** Replaces what is saved, even what could not be read. Rejects when it cannot save. */
  save(goals: Goals): Promise<void>
}
