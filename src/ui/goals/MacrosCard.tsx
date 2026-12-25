import { type ReactNode, type Ref, useRef } from "react"
import type { Macro, MacroGap, MacroPreset } from "../../core/domain/goals"
import { m } from "../../paraglide/messages.js"
import { getLocale } from "../../paraglide/runtime.js"
import { Button } from "../Button"
import { Choice } from "../Choice"
import { Field } from "../Field"
import { formatWhole } from "../formatWhole"
import { Notice } from "../Notice"
import { Placeholder } from "../Placeholder"
import { TextLink } from "../TextLink"
import type { BindField, FormReading } from "./goalsForm"

const MACROS = ["protein", "carbs", "fat"] as const

const TINTS = {
  protein: "bg-macro-protein-tint",
  carbs: "bg-macro-carb-tint",
  fat: "bg-macro-fat-tint",
  fiber: "bg-macro-fiber-tint",
}

const COLORS = {
  protein: "bg-macro-protein",
  carbs: "bg-macro-carb",
  fat: "bg-macro-fat",
  fiber: "bg-macro-fiber",
}

/** Where the 14 g of fiber for each 1,000 kcal come from. Both pages state the number. */
const FIBER_SOURCES = {
  "pt-BR": "https://www.scielo.br/j/abem/a/PZdwfM5xZKG8BmB9YH59crf/?lang=pt",
  en: "https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/reference-values-macronutrients.html",
}

type MacrosCardProps = {
  bind: BindField
  macros: FormReading["macros"]
  /** Undefined when the grams were typed. */
  preset: MacroPreset | undefined
  onChoosePreset: (preset: MacroPreset) => void
  onAdjust: () => void
}

export function MacrosCard({ bind, macros, preset, onChoosePreset, onAdjust }: MacrosCardProps) {
  const title = useRef<HTMLHeadingElement>(null)
  const names = getMacroNames()

  function adjust() {
    onAdjust()
    // The button goes away with the notice. On a phone the title is far above, so nothing scrolls.
    title.current?.focus({ preventScroll: true })
  }

  return (
    <MacrosFrame
      titleRef={title}
      presets={<PresetChoice value={preset} onChange={onChoosePreset} />}
    >
      <div className={BLOCKS}>
        {MACROS.map((macro) => (
          <Block key={macro} name={macro} share={macros[macro].share ?? 0}>
            <Field
              {...bind(macro)}
              layout="block"
              label={names[macro]}
              placeholder="–"
              unit={<GramsUnit />}
              help={<MacroNote {...macros[macro]} />}
            />
          </Block>
        ))}
      </div>
      {macros.gap && <GapNotice gap={macros.gap} onAdjust={adjust} />}
      <Block name="fiber">
        <Field
          {...bind("fiber")}
          layout="rowWithLongHelp"
          label={<FiberName />}
          placeholder="–"
          unit={<GramsUnit />}
          help={m.goals_fiber_hint()}
        />
      </Block>
    </MacrosFrame>
  )
}

/** The card while the goals are being read. */
export function LoadingMacrosCard() {
  const names = getMacroNames()
  return (
    <MacrosFrame
      presets={
        // The real options, to take the same space however they wrap.
        <div className="invisible">
          <PresetChoice value={undefined} onChange={() => {}} />
        </div>
      }
    >
      <div className={BLOCKS}>
        {MACROS.map((macro) => (
          <Block key={macro} name={macro} share={0}>
            <div className="flex min-h-14 items-center justify-between gap-3 lg:block">
              <div>
                <p className="text-label">{names[macro]}</p>
                {/* As tall as the note. From `lg` the note is below the number. */}
                <div className="text-micro min-h-lh lg:hidden" />
              </div>
              <div className="flex flex-none justify-end pe-4 lg:mt-2 lg:h-12 lg:items-center">
                <Placeholder className="h-7 w-14" />
              </div>
              <div className="text-micro mt-2 hidden min-h-lh lg:block" />
            </div>
          </Block>
        ))}
      </div>
      <Block name="fiber">
        <div className="flex min-h-14 items-center justify-between gap-3">
          <div>
            <p className="text-label">
              <FiberName />
            </p>
            <p className="text-micro text-ink-muted font-semibold">{m.goals_fiber_hint()}</p>
          </div>
          {/* As wide as the field, so that the note breaks in the same place. */}
          <div className="flex w-20 flex-none justify-end pe-4">
            <Placeholder className="h-7 w-14" />
          </div>
        </div>
      </Block>
    </MacrosFrame>
  )
}

const BLOCKS = "grid grid-cols-1 gap-3 lg:grid-cols-3 lg:gap-4"

type MacrosFrameProps = {
  titleRef?: Ref<HTMLHeadingElement>
  presets: ReactNode
  /** The blocks and the notice, down to the fiber. */
  children: ReactNode
}

function MacrosFrame({ titleRef, presets, children }: MacrosFrameProps) {
  return (
    <section className="bg-surface shadow-card mt-7 flex flex-col gap-4 rounded-xl p-5 sm:p-7">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          {/* It takes the focus when the button that adjusts the macros goes away. */}
          <h2 ref={titleRef} tabIndex={-1} className="text-section">
            {m.goals_macros_title()}
          </h2>
          <p className="text-support text-ink-muted mt-1">{m.goals_macros_intro()}</p>
        </div>
        {presets}
      </div>
      {children}
      <p className="text-support text-ink-muted">
        {m.goals_fiber_recommended()}{" "}
        <TextLink href={FIBER_SOURCES[getLocale()]} newTab>
          {m.goals_fiber_source()}
        </TextLink>
      </p>
    </section>
  )
}

type PresetChoiceProps = {
  value: MacroPreset | undefined
  onChange: (preset: MacroPreset) => void
}

const PresetChoice = ({ value, onChange }: PresetChoiceProps) => (
  <Choice
    legend={m.goals_presets_legend()}
    hideLegend
    name="preset"
    options={[
      { value: "balanced", label: m.goals_preset_balanced() },
      { value: "moreProtein", label: m.goals_preset_more_protein() },
      { value: "fewerCarbs", label: m.goals_preset_fewer_carbs() },
    ]}
    value={value}
    onChange={onChange}
  />
)

type BlockProps = {
  name: Macro | "fiber"
  /** From 0 to 1. Draws the bar, only where there is room for it. */
  share?: number
  children: ReactNode
}

/** The colored box of a macro or of the fiber, with its marker: a stripe, and from `lg` a dot. */
function Block({ name, share, children }: BlockProps) {
  const place = name === "fiber" ? "lg:self-center" : "lg:absolute lg:end-4 lg:top-5"
  return (
    <div className={`relative flex gap-3 rounded-lg p-3 lg:p-4 ${TINTS[name]}`}>
      <span
        aria-hidden="true"
        className={`my-1.5 w-2.5 flex-none rounded-full lg:my-0 lg:size-3 ${place} ${COLORS[name]}`}
      />
      <div className="min-w-0 flex-1">
        {children}
        {share !== undefined && (
          <div
            aria-hidden="true"
            className="bg-surface mt-2 hidden h-2 overflow-hidden rounded-full lg:block"
          >
            <div
              style={{ width: `${share * 100}%` }}
              className={`h-full rounded-full transition-[width] motion-reduce:transition-none ${COLORS[name]}`}
            />
          </div>
        )}
      </div>
    </div>
  )
}

const getMacroNames = (): Record<Macro, string> => ({
  protein: m.goals_protein(),
  carbs: m.goals_carbs(),
  fat: m.goals_fat(),
})

const FiberName = () => (
  <>
    {m.goals_fiber()} <span className="text-ink-muted">{m.goals_fiber_at_least()}</span>
  </>
)

const GramsUnit = () => (
  <>
    <span className="lg:hidden">{m.unit_grams()}</span>
    <span className="hidden lg:inline">{m.unit_grams_per_day()}</span>
  </>
)

/** "640 kcal · 30%", and from `lg` one part at each end of the block. */
function MacroNote({ kcal, share }: FormReading["macros"][Macro]) {
  return (
    <span className="tabular-nums lg:flex lg:justify-between">
      <span>{m.kcal_amount({ kcal: kcal === undefined ? "–" : formatWhole(kcal) })}</span>
      <span className="lg:hidden"> · </span>
      <span>{share === undefined ? "–" : formatWhole(share * 100)}%</span>
    </span>
  )
}

function GapNotice({ gap, onAdjust }: { gap: MacroGap; onAdjust: () => void }) {
  const { totalKcal, diffKcal } = gap
  const numbers = { total: formatWhole(totalKcal), diff: formatWhole(Math.abs(diffKcal)) }
  const goal = formatWhole(totalKcal - diffKcal)
  return (
    <Notice
      action={
        // Three macros at 0 have nothing to scale.
        totalKcal > 0 && (
          <Button variant="raised" onClick={onAdjust}>
            {m.goals_macros_adjust({ goal })}
          </Button>
        )
      }
    >
      {diffKcal > 0 ? m.goals_macros_over(numbers) : m.goals_macros_under(numbers)}
    </Notice>
  )
}
