import { useEffect, useRef } from "react"
import type { Lunchbox } from "../../core/domain/lunchbox"
import { m } from "../../paraglide/messages.js"
import { Button } from "../Button"
import { Dialog, type DialogHandle } from "../Dialog"
import { useToast } from "../Toast"
import { explainFailure } from "./explainFailure"
import { useLunchboxName } from "./useLunchboxName"
import { useLunchboxStore } from "./useLunchboxes"

type RenameDialogProps = { lunchbox: Lunchbox; onClosed: () => void }

/** Changes the name of a saved lunchbox, and nothing else of it. */
export function RenameDialog({ lunchbox, onClosed }: RenameDialogProps) {
  const dialog = useRef<DialogHandle>(null)
  const { input, field, getName } = useLunchboxName(lunchbox.name)
  const { lunchboxStore, readAgain } = useLunchboxStore()
  const showToast = useToast()

  // `Dialog` already opened, with the focus on its X.
  useEffect(() => {
    input.current?.focus()
    input.current?.setSelectionRange(lunchbox.name.length, lunchbox.name.length)
  }, [input, lunchbox.name])

  async function rename() {
    const name = getName()
    if (!name) return
    const problem = await explainFailure(lunchboxStore.change(lunchbox.id, { name }))
    if (problem) {
      showToast({ tone: "error", message: problem })
      return
    }
    // Also when another tab deleted it: there is nothing left to rename, and the list shows it.
    await readAgain()
    dialog.current?.close()
  }

  return (
    <Dialog
      ref={dialog}
      size="small"
      title={m.lunchbox_rename_title()}
      action={
        <Button type="submit" variant="primary" size="large" icon="check">
          {m.lunchbox_rename()}
        </Button>
      }
      onSubmit={rename}
      onClosed={onClosed}
    >
      {field}
    </Dialog>
  )
}
