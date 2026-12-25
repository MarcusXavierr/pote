import { createContext, type ReactNode, useContext, useRef } from "react"
import type { Lunchbox } from "../../core/domain/lunchbox"
import type { PutBack } from "../../core/ports/LunchboxStore"
import { m } from "../../paraglide/messages.js"
import { formatWhole } from "../formatWhole"
import { useToast } from "../Toast"
import { describeFailure, explainFailure } from "./explainFailure"
import { useLunchboxStore } from "./useLunchboxes"

/** Says whether it was deleted. */
type DeleteLunchbox = (lunchbox: Lunchbox) => Promise<boolean>

/** What the last toast brings back. */
type Deleted = { putBacks: PutBack[]; isToastOpen: () => boolean }

const DeleteContext = createContext<DeleteLunchbox | null>(null)

/**
 * Deletes lunchboxes, with a toast to bring them back. Those deleted while the toast is open add up, and "Desfazer"
 * restores all of them. It goes above the pages, because the toast stays when the page changes.
 */
export function DeletedLunchboxesProvider({ children }: { children: ReactNode }) {
  const { lunchboxStore, readAgain } = useLunchboxStore()
  const showToast = useToast()
  const last = useRef<Deleted>({ putBacks: [], isToastOpen: () => false })

  const deleteLunchbox: DeleteLunchbox = async (lunchbox) => {
    const putBack = await lunchboxStore.remove(lunchbox).catch(() => "refused" as const)
    if (typeof putBack === "string") {
      showToast({ tone: "error", message: describeFailure(putBack) })
      return false
    }
    offerUndo([putBack])
    await readAgain()
    return true
  }

  /** `problem` is why the last try to bring them back failed. */
  function offerUndo(added: PutBack[], problem?: string) {
    const putBacks = last.current.isToastOpen() ? [...last.current.putBacks, ...added] : added
    const count = putBacks.length
    const isToastOpen = showToast({
      tone: problem ? "error" : "neutral",
      message:
        problem ??
        (count === 1 ? m.lunchbox_deleted() : m.lunchboxes_deleted({ count: formatWhole(count) })),
      action: { label: m.pot_undo(), onClick: () => void restore(putBacks) },
    })
    last.current = { putBacks, isToastOpen }
  }

  async function restore(putBacks: PutBack[]) {
    for (const [index, putBack] of putBacks.entries()) {
      const problem = await explainFailure(putBack())
      if (problem) {
        offerUndo(putBacks.slice(index), problem)
        break
      }
    }
    await readAgain()
  }

  return <DeleteContext value={deleteLunchbox}>{children}</DeleteContext>
}

export function useDeleteLunchbox(): DeleteLunchbox {
  const deleteLunchbox = useContext(DeleteContext)
  if (!deleteLunchbox) {
    throw new Error("useDeleteLunchbox needs a DeletedLunchboxesProvider above it")
  }
  return deleteLunchbox
}
