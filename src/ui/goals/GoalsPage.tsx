import { type SubmitEvent, useEffect, useState } from "react"
import { DEFAULT_GOALS, type Goals, planDay } from "../../core/domain/goals"
import { m } from "../../paraglide/messages.js"
import { Button } from "../Button"
import { Notice } from "../Notice"
import { useToast } from "../Toast"
import { DayCard, LoadingDayCard } from "./DayCard"
import {
  type FormState,
  leaveEveryField,
  leaveField,
  readForm,
  startForm,
  suggestSplit,
  typeInField,
} from "./goalsForm"
import { LoadingSuggestionCard, SuggestionCard } from "./SuggestionCard"
import { useGoals, useSaveGoals } from "./useGoals"

const CONFIRMATION_MS = 2000
const COLUMNS = "grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,1.24fr)_minmax(0,1fr)]"

export function GoalsPage() {
  const { data, isPending, errorUpdateCount } = useGoals()
  // Not `isLoadingError`: reading again in the background turns it off, and the form would go away.
  const unreadable = data === undefined && errorUpdateCount > 0

  if (isPending && !unreadable) {
    return (
      <div className={COLUMNS}>
        <LoadingDayCard />
        <LoadingSuggestionCard />
      </div>
    )
  }
  return (
    <>
      {unreadable && <Notice className="mb-4">{m.goals_unreadable()}</Notice>}
      <GoalsForm saved={data ?? DEFAULT_GOALS} />
    </>
  )
}

function GoalsForm({ saved }: { saved: Goals }) {
  // Null until the person changes something, so an untouched form shows goals saved in another tab.
  const [draft, setDraft] = useState<FormState | null>(null)
  const [justSaved, setJustSaved] = useState(false)
  const saveGoals = useSaveGoals()
  const showToast = useToast()
  const form = draft ?? startForm(saved)
  const { fields, firstInvalid, goals } = readForm(form)
  const plan = goals && planDay(goals)
  // What was typed while it was saving is not saved yet.
  const confirmsSave = justSaved && !draft

  useEffect(() => {
    if (!justSaved) return
    const timer = setTimeout(() => setJustSaved(false), CONFIRMATION_MS)
    return () => clearTimeout(timer)
  }, [justSaved])

  function edit(change: (form: FormState) => FormState) {
    setDraft(change(form))
    setJustSaved(false)
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!goals) {
      setDraft(leaveEveryField(form))
      const input = firstInvalid && event.currentTarget.elements.namedItem(firstInvalid)
      if (input instanceof HTMLElement) input.focus()
      return
    }
    if (saveGoals.isPending) return
    saveGoals.mutate(goals, {
      onSuccess: () => {
        // What was typed while it was saving stays.
        setDraft((current) => (current === draft ? null : current))
        setJustSaved(true)
      },
      onError: () => showToast({ tone: "error", message: m.save_failed() }),
    })
  }

  return (
    <form noValidate onSubmit={submit}>
      <div className={COLUMNS}>
        <DayCard
          fields={fields}
          plan={plan}
          onType={(field, text) => edit((current) => typeInField(current, field, text))}
          // Leaving a field that nobody changed is not an edit.
          onLeave={(field) => setDraft((current) => current && leaveField(current, field))}
          onSuggestSplit={() => edit(suggestSplit)}
        />
        <SuggestionCard fields={fields} plan={plan} />
      </div>
      <div className="mt-7 flex flex-col gap-3 sm:flex-row-reverse">
        <Button type="submit" variant="primary" size="large">
          {confirmsSave ? m.goals_saved() : m.goals_save()}
        </Button>
        <Button
          variant="secondary"
          size="large"
          disabled={!draft}
          onClick={() => {
            setDraft(null)
            setJustSaved(false)
          }}
        >
          {m.goals_cancel()}
        </Button>
      </div>
      <output className="sr-only">{confirmsSave && m.goals_saved()}</output>
    </form>
  )
}
