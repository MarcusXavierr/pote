import { type ReactNode, useId } from "react"
import type { DayPlan, Meal, MealSuggestion } from "../../core/domain/goals"
import { m } from "../../paraglide/messages.js"
import { formatWhole } from "../formatWhole"
import { Icon } from "../Icon"
import { Placeholder } from "../Placeholder"
import type { FormReading } from "./goalsForm"

const MEALS = ["lunch", "dinner"] as const

/** Without a valid form, only the calories of a typed meal are known. */
type Suggestion = {
  meal: Meal
  kcal: number | undefined
  grams?: MealSuggestion["grams"]
}

type SuggestionCardProps = {
  fields: FormReading["fields"]
  /** Undefined while a field is invalid. */
  plan: DayPlan | undefined
}

export function SuggestionCard({ fields, plan }: SuggestionCardProps) {
  const suggestions: Suggestion[] =
    plan?.suggestions ??
    MEALS.map((meal) => ({ meal, kcal: fields[meal].kcal })).filter(({ kcal }) => kcal !== 0)
  const [first, second] = suggestions

  return (
    <SuggestionFrame>
      {!first && (
        <p className="bg-surface text-label rounded-lg p-4 font-bold">
          {m.goals_suggestion_empty()}
        </p>
      )}
      <MealCards
        // Equal meals share one card where the screen is small.
        shared={first && second && first.kcal === second.kcal ? showSuggestion(first) : undefined}
        meals={suggestions.map((suggestion) => ({
          meal: suggestion.meal,
          values: showSuggestion(suggestion),
        }))}
      />
    </SuggestionFrame>
  )
}

/** The card while the goals are being read. */
export function LoadingSuggestionCard() {
  const block = <Placeholder className="h-4 w-12 align-middle" />
  const kcal = <Placeholder className="h-5 w-13 align-middle" />
  const values = { kcal, protein: block, carbs: block, fat: block, fiber: block }
  return (
    <SuggestionFrame>
      <MealCards shared={values} meals={MEALS.map((meal) => ({ meal, values }))} />
    </SuggestionFrame>
  )
}

function SuggestionFrame({ children }: { children: ReactNode }) {
  return (
    <section className="bg-brand-tint flex flex-col gap-4 rounded-xl p-5 sm:p-7">
      <div>
        <h2 className="text-section">{m.goals_suggestion_title()}</h2>
        <p className="text-support text-ink-brand mt-1">{m.goals_suggestion_intro()}</p>
      </div>
      {children}
      <p className="text-support text-ink-brand flex items-start gap-2.5">
        <Icon name="info" className="mt-0.5 flex-none" />
        {m.goals_suggestion_note()}
      </p>
    </section>
  )
}

type Values = Record<"kcal" | "protein" | "carbs" | "fat" | "fiber", ReactNode>

const showGrams = (grams: number | undefined) =>
  grams === undefined ? "–" : m.about_grams({ grams: formatWhole(grams) })

function showSuggestion({ kcal, grams }: Suggestion): Values {
  return {
    kcal: kcal === undefined ? "–" : formatWhole(kcal),
    protein: showGrams(grams?.protein),
    carbs: showGrams(grams?.carbs),
    fat: showGrams(grams?.fat),
    fiber: showGrams(grams?.fiber),
  }
}

type MealCardsProps = {
  /** When set, phones show it as one card for both meals. */
  shared: Values | undefined
  meals: { meal: Meal; values: Values }[]
}

// CSS picks the cards and not the code: the HTML is written before the size of the screen is known.
function MealCards({ shared, meals }: MealCardsProps) {
  const names = { lunch: m.goals_lunch(), dinner: m.goals_dinner() }
  return (
    <>
      {shared && (
        <div className="sm:hidden">
          <MealCard name={m.goals_lunch_and_dinner()} unit={m.goals_kcal_each()} values={shared} />
        </div>
      )}
      {meals.map(({ meal, values }) => (
        <div key={meal} className={shared && "hidden sm:block"}>
          <MealCard name={names[meal]} unit={m.unit_kcal()} values={values} />
        </div>
      ))}
    </>
  )
}

function MealCard({ name, unit, values }: { name: string; unit: string; values: Values }) {
  const nameId = useId()
  const macros = [
    {
      label: m.macro_protein(),
      value: values.protein,
      tint: "bg-macro-protein-tint",
      ink: "text-macro-protein-ink",
    },
    {
      label: m.macro_carbs(),
      value: values.carbs,
      tint: "bg-macro-carb-tint",
      ink: "text-macro-carb-ink",
    },
    {
      label: m.macro_fat(),
      value: values.fat,
      tint: "bg-macro-fat-tint",
      ink: "text-macro-fat-ink",
    },
  ]

  return (
    <article aria-labelledby={nameId} className="bg-surface rounded-lg p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 id={nameId} className="text-item">
          {name}
        </h3>
        <p className="text-ink-muted text-support font-bold">
          <span className="text-title text-ink tabular-nums">{values.kcal}</span> {unit}
        </p>
      </div>
      <dl className="grid grid-cols-3 gap-2 max-[22.5rem]:gap-x-1 text-center">
        {macros.map(({ label, value, tint, ink }) => (
          <div key={label} className={`flex flex-col-reverse rounded-md py-2.5 ${tint}`}>
            <dt className={`text-micro ${ink}`}>{label}</dt>
            <dd className="text-number-chip max-[22.5rem]:text-number-grams whitespace-nowrap tabular-nums">
              {value}
            </dd>
          </div>
        ))}
        <div className="bg-macro-fiber-tint col-span-3 flex min-h-11 items-center justify-between gap-3 rounded-md px-4">
          <dt className="text-micro text-macro-fiber-ink">{m.macro_fiber_at_least()}</dt>
          <dd className="text-number-grams tabular-nums">{values.fiber}</dd>
        </div>
      </dl>
    </article>
  )
}
