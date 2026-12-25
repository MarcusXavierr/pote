import { m } from "../../paraglide/messages.js"
import { Icon } from "../Icon"
import { useNumberDraft } from "./useNumberDraft"

type GramsStepperProps = {
  /** The food, for the names that are read out. */
  name: string
  grams: number
  /** Whole grams. At each limit its button is disabled. */
  range: { min: number; max: number }
  onStep: (by: 5 | -5) => void
  onType: (grams: number) => void
}

/** The grams of a food, between the - and + buttons. */
export function GramsStepper({ name, grams, range, onStep, onType }: GramsStepperProps) {
  const shown = Math.round(grams)
  const { onChange, ...input } = useNumberDraft({ value: shown, onCommit: onType })
  return (
    <div className="bg-surface-sunken has-[input:focus]:shadow-focus inline-flex h-12 flex-none items-center rounded-full transition-shadow">
      <StepButton
        icon="minus"
        label={m.pot_less({ food: name })}
        disabled={shown <= range.min}
        onClick={() => onStep(-5)}
      />
      {/* As wide as three digits, so that the buttons stay under the finger. A tap on the unit focuses too. */}
      <label className="text-number-grams flex min-w-14 items-center justify-center self-stretch tabular-nums">
        <input
          {...input}
          aria-label={m.pot_grams_of({ food: name })}
          inputMode="decimal"
          autoComplete="off"
          // Firefox has no field-sizing.
          size={Math.max(input.value.length, 1)}
          onChange={(event) => onChange(event.target.value)}
          className="field-sizing-content min-w-[1ch] self-stretch bg-transparent text-end outline-none focus-visible:outline-none"
        />
        <span aria-hidden="true" className="ms-1">
          {m.unit_grams()}
        </span>
      </label>
      <StepButton
        icon="plus"
        label={m.pot_more({ food: name })}
        disabled={shown >= range.max}
        onClick={() => onStep(5)}
      />
    </div>
  )
}

type StepButtonProps = {
  icon: "minus" | "plus"
  label: string
  disabled: boolean
  onClick: () => void
}

/** `aria-disabled` and not `disabled`, which would take the focus away when a tap reaches the limit. */
const StepButton = ({ icon, label, disabled, onClick }: StepButtonProps) => (
  <button
    type="button"
    aria-label={label}
    aria-disabled={disabled}
    onClick={() => {
      if (!disabled) onClick()
    }}
    className="group/step inline-flex size-12 flex-none items-center justify-center rounded-full aria-disabled:cursor-not-allowed"
  >
    <span className="bg-surface text-brand-strong group-hover/step:bg-brand-tint group-aria-disabled/step:text-ink-muted/60 inline-flex size-10 items-center justify-center rounded-full shadow-sm transition-colors group-aria-disabled/step:bg-transparent group-aria-disabled/step:shadow-none">
      <Icon name={icon} />
    </span>
  </button>
)
