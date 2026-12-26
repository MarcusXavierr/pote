import { type ReactNode, type Ref, useRef, useState } from "react"
import type { Food } from "../../core/domain/food"
import type { Goals, Grams } from "../../core/domain/goals"
import { getTotals, type Pot, startPot } from "../../core/domain/pot"
import type { PotEdit } from "../../core/domain/potEditor"
import { compareWithGoals, type PotComparison } from "../../core/domain/potGoals"
import { m } from "../../paraglide/messages.js"
import { Button } from "../Button"
import { Field } from "../Field"
import { formatTenth } from "../formatTenth"
import { formatWhole } from "../formatWhole"
import { Placeholder } from "../Placeholder"
import { PageLink } from "../TextLink"
import { WhileReading } from "../WhileReading"
import { MacroBar } from "./MacroBar"
import { LoadingOilTip, OilTip } from "./OilTip"
import { useNumberDraft } from "./useNumberDraft"

const MAX_KCAL = 9999

type CaloriesCardProps = {
  pot: Pot
  foods: ReadonlyMap<string, Food>
  /** Null when none are saved: the card then uses the default ones. */
  goals: Goals | null
  /** It comes in place of the loading card, and not of another pot. */
  isAfterReading: boolean
  onEdit: (edit: PotEdit) => void
  saveLabel: string
  /** The person wants to save the pot, as a new lunchbox or over the one it came from. */
  onSave: () => void
  saveButtonRef: Ref<HTMLButtonElement>
}

/** The calories of the pot, which are a field, with its nutrients next to what the goals suggest. */
export function CaloriesCard({
  pot,
  foods,
  goals,
  isAfterReading,
  onEdit,
  saveLabel,
  onSave,
  saveButtonRef,
}: CaloriesCardProps) {
  const field = useNumberDraft({
    // What was typed, and not the sum of the rounded grams, which can be 1 kcal away.
    value: pot.kcal,
    isValid: (typed) => typed >= 1 && typed <= MAX_KCAL,
    onCommit: (kcal) => onEdit({ type: "typeKcal", kcal }),
  })
  const { grams, protein, carbs, fat, fiber } = getTotals(pot.foods)
  const comparison = compareWithGoals(pot, goals, foods)
  const card = useRef<HTMLElement>(null)
  const [addedOil, setAddedOil] = useState<string>()
  // So that the next time is announced again, and this one does not come back.
  if (comparison.oil && addedOil !== undefined) setAddedOil(undefined)

  function addOil(oil: Food) {
    onEdit({ type: "add", food: oil })
    setAddedOil(oil.name)
    // The button goes away. The field would open the keyboard of a phone.
    card.current?.focus({ preventScroll: true })
  }

  return (
    <CardFrame
      cardRef={card}
      kcal={
        <Field
          {...field}
          look="heroOnBuilder"
          label={m.pot_kcal()}
          unit={m.unit_kcal()}
          autoComplete="off"
        />
      }
      goalsKcal={<GoalsKcal kcal={comparison.kcal} />}
      nutrients={{
        protein: formatWhole(protein),
        carbs: formatWhole(carbs),
        fat: formatTenth(fat),
        fiber: formatTenth(fiber),
      }}
      bars={comparison.bars}
      note={m.pot_goals_legend()}
    >
      <OilTip oil={comparison.oil} isAfterReading={isAfterReading} onAdd={addOil} />
      <output className="sr-only">{addedOil && m.foods_added({ food: addedOil })}</output>
      <SaveButton ref={saveButtonRef} label={saveLabel} disabled={grams === 0} onClick={onSave} />
    </CardFrame>
  )
}

/** The card while the pot is being read. It has the size of a card with goals, for who comes back. */
export function LoadingCaloriesCard() {
  const zero = <WhileReading className="h-4 w-8 align-middle">{formatWhole(0)}</WhileReading>
  return (
    <CardFrame
      kcal={
        <div className="flow-root">
          <p className="text-label text-ink-muted mb-2">{m.pot_kcal()}</p>
          {/* With the margin, as tall as the field. */}
          <p className="mb-6 flex h-18 items-center lg:mb-6.5 lg:h-20">
            <WhileReading className="h-14 w-36">
              <span className="lg:text-kcal-hero text-[4rem] leading-none font-black tracking-[-0.03em] tabular-nums">
                {formatWhole(startPot(null).kcal)}
              </span>
              <span className="text-ink-muted ms-2 text-[1.375rem] font-extrabold">
                {m.unit_kcal()}
              </span>
            </WhileReading>
          </p>
        </div>
      }
      goalsKcal={<GoalsKcal kcal={undefined} className="noscript:hidden" />}
      nutrients={{ protein: zero, carbs: zero, fat: zero, fiber: zero }}
      bars="reading"
      note={
        // As tall as the text that comes here.
        <span className="relative block">
          <Placeholder className="absolute top-1 h-3.5 w-full" />
          <span className="invisible">{m.pot_goals_legend()}</span>
        </span>
      }
    >
      <LoadingOilTip />
      {/* Without JavaScript it would do nothing. */}
      <SaveButton label={m.lunchbox_save()} disabled className="noscript:hidden" />
    </CardFrame>
  )
}

type SaveButtonProps = {
  label: string
  disabled: boolean
  onClick?: () => void
  className?: string
  ref?: Ref<HTMLButtonElement>
}

/** At the bottom of the card, whatever its height. */
const SaveButton = ({ label, className = "", ...rest }: SaveButtonProps) => (
  <div className={`mt-auto pt-4.5 sm:pt-5 ${className}`}>
    <Button variant="primary" size="large" icon="save" className="w-full" {...rest}>
      {label}
    </Button>
  </div>
)

/** The calories of the goals. It keeps its place when it has nothing to say, or typing would move the card. */
const GoalsKcal = ({
  kcal,
  className = "",
}: Pick<PotComparison, "kcal"> & { className?: string }) => (
  <p
    className={`text-micro xl:text-support text-ink-muted mt-2.5 min-h-[1lh] leading-normal font-semibold lg:text-balance max-[22.5rem]:min-h-[2lh] lg:mt-0 lg:min-h-0 lg:flex-1 lg:text-end ${className}`}
  >
    {kcal?.kind === "default" && (
      <span className="block text-balance">
        {m.pot_default_goals({ kcal: formatWhole(kcal.dailyKcal) })}{" "}
        <PageLink to="/metas" oneLine>
          {m.pot_change_goals()}
        </PageLink>
      </span>
    )}
    {kcal?.kind === "one" && (
      <>
        {m.pot_goals_kcal()} <GoalKcal kcal={kcal.kcal} />
      </>
    )}
    {kcal?.kind === "perMeal" && (
      <>
        {m.pot_goals_meals()} {/* Each meal stays on the line of its number. */}
        <span className="whitespace-nowrap">
          {m.pot_goals_lunch()} <GoalKcal kcal={kcal.lunch} />,
        </span>{" "}
        <span className="whitespace-nowrap">
          {m.pot_goals_dinner()} <GoalKcal kcal={kcal.dinner} />
        </span>
      </>
    )}
  </p>
)

const GoalKcal = ({ kcal }: { kcal: number }) => (
  <span className="text-ink font-extrabold whitespace-nowrap tabular-nums">
    {m.kcal_amount({ kcal: formatWhole(kcal) })}
  </span>
)

type CardFrameProps = {
  cardRef?: Ref<HTMLElement>
  kcal: ReactNode
  goalsKcal: ReactNode
  nutrients: Record<keyof Grams, ReactNode>
  bars: PotComparison["bars"] | "reading"
  note: ReactNode
  children?: ReactNode
}

function CardFrame({ cardRef, kcal, goalsKcal, nutrients, bars, note, children }: CardFrameProps) {
  const isReading = bars === "reading"
  const names = {
    protein: m.goals_protein(),
    carbs: m.pot_carbs(),
    fat: m.goals_fat(),
    fiber: m.goals_fiber(),
  }
  return (
    <section
      ref={cardRef}
      tabIndex={-1}
      aria-label={m.pot_kcal()}
      className="bg-surface shadow-card relative flex flex-col rounded-xl p-5 sm:p-7"
    >
      <div className="lg:flex lg:items-baseline-last lg:gap-4">
        {kcal}
        {goalsKcal}
      </div>
      {/* Two boxes in each row on a phone, where four have no room for "de ~150 g". From `lg` the names, the bars and
      the numbers are three columns that every row shares, and the rows spread over the height of the card, which is
      the one of the pot beside it. */}
      <dl className="mt-4 grid grid-cols-2 gap-2 min-[30rem]:max-lg:grid-cols-4 lg:mt-7 lg:flex-1 lg:grid-cols-[minmax(5.5rem,auto)_minmax(0,1fr)_minmax(7.5rem,auto)] lg:content-between lg:gap-x-4 lg:gap-y-2.5">
        {MACROS.map((macro) => (
          <Nutrient
            key={macro}
            macro={macro}
            name={names[macro]}
            bar={isReading ? "reading" : bars[macro]}
          >
            {nutrients[macro]}
          </Nutrient>
        ))}
      </dl>
      <p
        className={`text-micro text-ink-muted mt-3 lg:mt-5 leading-normal font-semibold text-pretty ${isReading ? "noscript:hidden" : ""}`}
      >
        {note}
      </p>
      {children}
    </section>
  )
}

const MACROS = ["protein", "carbs", "fat", "fiber"] as const

// Below `lg` each nutrient is a box of its color. From there it is a row.
const COLORS = {
  protein: "bg-macro-protein-tint text-macro-protein-ink",
  carbs: "bg-macro-carb-tint text-macro-carb-ink",
  fat: "bg-macro-fat-tint text-macro-fat-ink",
  fiber: "bg-macro-fiber-tint text-macro-fiber-ink",
}

type NutrientProps = {
  macro: keyof Grams
  name: string
  /** Undefined when there is nothing to compare with. */
  bar: { goal: number; filled: number } | "reading" | undefined
  children: ReactNode
}

function Nutrient({ macro, name, bar, children }: NutrientProps) {
  return (
    <div
      className={`flex flex-col rounded-md px-3 py-2.5 lg:text-ink lg:col-span-3 lg:grid lg:min-h-0 lg:grid-cols-subgrid lg:items-center lg:bg-transparent lg:p-0 ${COLORS[macro]}`}
    >
      <dt className="text-micro leading-normal lg:text-item lg:font-bold">{name}</dt>
      <dd className="text-micro lg:text-body lg:text-ink-muted mt-1 flex flex-col leading-normal font-bold whitespace-nowrap tabular-nums lg:col-span-2 lg:grid lg:grid-cols-subgrid lg:items-center lg:mt-0">
        <div className={`lg:text-end ${bar ? "lg:col-start-2 lg:font-semibold" : "lg:col-span-2"}`}>
          <span className="text-ink lg:text-number-chip text-[1.375rem] leading-tight font-black lg:font-extrabold">
            {children}
          </span>{" "}
          <span className={bar ? "noscript:not-sr-only! lg:sr-only" : ""}>{m.unit_grams()}</span>
          {bar && bar !== "reading" && <GoalGrams goal={bar.goal} />}
          {bar === "reading" && (
            <span className="-mt-0.5 block noscript:hidden lg:hidden">&nbsp;</span>
          )}
        </div>
        {bar && (
          <MacroBar
            macro={macro}
            filled={bar === "reading" ? 0 : bar.filled}
            className={`mt-[7px] mb-px lg:order-first lg:m-0 ${bar === "reading" ? "noscript:hidden" : ""}`}
          />
        )}
      </dd>
    </div>
  )
}

/** " de ~50 g". A screen reader says "de cerca de 50 g", because it does not read "~" well. */
function GoalGrams({ goal }: { goal: number }) {
  const grams = formatWhole(goal)
  return (
    <>
      {" "}
      <span aria-hidden="true" className="lg:text-body -mt-0.5 block lg:inline">
        {m.pot_of_goal({ goal: grams })}
      </span>{" "}
      <span className="sr-only">{m.pot_of_goal_spoken({ goal: grams })}</span>
    </>
  )
}
