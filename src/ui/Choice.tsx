type ChoiceProps<T extends string> = {
  legend: string
  /** Leaves the legend to screen readers only, for when the screen already says what the options are. */
  hideLegend?: boolean
  /** Groups the options, so it must be unique on the page. */
  name: string
  options: { value: T; label: string }[]
  /** `undefined` leaves every option unchecked. */
  value: T | undefined
  onChange: (value: T) => void
}

export function Choice<T extends string>({
  legend,
  hideLegend = false,
  name,
  options,
  value,
  onChange,
}: ChoiceProps<T>) {
  return (
    <fieldset>
      <legend className={hideLegend ? "sr-only" : "text-micro text-ink-muted mb-2"}>
        {legend}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            // `relative` holds the hidden radio here, or focusing it scrolls the page.
            className="bg-surface-sunken text-label text-ink has-checked:bg-brand-strong has-checked:text-surface has-focus-visible:outline-brand relative inline-flex min-h-11 cursor-pointer items-center rounded-full px-[18px] transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
          >
            <input
              type="radio"
              className="sr-only"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
