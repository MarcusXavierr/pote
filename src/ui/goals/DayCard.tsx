import type { ReactNode } from "react"
import { DEFAULT_GOALS, type Meal } from "../../core/domain/goals"
import { m } from "../../paraglide/messages.js"
import { Button } from "../Button"
import { Field } from "../Field"
import { formatWhole } from "../formatWhole"
import { Notice } from "../Notice"
import { Placeholder } from "../Placeholder"
import type { BindField, FormReading } from "./goalsForm"

const CARD = "bg-surface shadow-card rounded-xl p-5 sm:p-7"
const ROWS = "divide-line mt-3 divide-y-2"

const PART_COLORS = {
  rest: "bg-surface-sunken text-ink border-line border",
  lunch: "bg-brand-strong text-surface",
  dinner: "bg-brand-ring text-ink",
}

type Part = keyof typeof PART_COLORS

type Calories = NonNullable<FormReading["calories"]>

type DayCardProps = {
  bind: BindField
  calories: Calories | undefined
  onSuggestSplit: () => void
}

export function DayCard({ bind, calories, onSuggestSplit }: DayCardProps) {
  const bindMeal = (meal: Meal) => ({
    ...bind(meal),
    unit: m.unit_kcal(),
    layout: "row" as const,
    placeholder: "–",
    help: m.goals_share({
      percent: calories ? formatWhole(calories.meals[meal].share * 100) : "–",
    }),
  })

  return (
    <section className={CARD}>
      <Field
        {...bind("day")}
        unit={m.unit_kcal()}
        look="hero"
        label={m.goals_day_label()}
        help={m.goals_day_hint({ kcal: formatWhole(DEFAULT_GOALS.dailyKcal) })}
      />
      <SplitTitle />
      <DayBar calories={calories} />
      <div className={ROWS}>
        <Row part="lunch">
          <Field {...bindMeal("lunch")} label={<PartName part="lunch" />} />
        </Row>
        <Row part="dinner">
          <Field {...bindMeal("dinner")} label={<PartName part="dinner" />} />
        </Row>
        <Row part="rest">
          <Field
            readOnly
            layout="row"
            label={<PartName part="rest" />}
            help={m.goals_rest_hint()}
            value={calories ? formatWhole(calories.leftKcal) : "–"}
            onChange={() => {}}
            unit={m.unit_kcal()}
          />
        </Row>
      </div>
      {calories && calories.overKcal > 0 && <OverNotice calories={calories} />}
      <Button variant="tonal" icon="restore" className="mt-4" onClick={onSuggestSplit}>
        {m.goals_use_suggestion()}
      </Button>
    </section>
  )
}

/** The card while the goals are being read. */
export function LoadingDayCard() {
  return (
    <section className={CARD}>
      <p className="text-label text-ink-muted mb-2">{m.goals_day_label()}</p>
      {/* As tall as the number with its line. */}
      <div className="flex h-24 items-center">
        <Placeholder className="h-14 w-44" />
      </div>
      {/* As tall as the hint, which has a number too. */}
      <div className="text-micro mt-1.5 min-h-lh max-[22.5rem]:min-h-[2lh]" />
      <SplitTitle />
      <DayBar calories={undefined} />
      <div className={ROWS}>
        {(["lunch", "dinner", "rest"] as const).map((part) => (
          <Row key={part} part={part}>
            <div className="flex min-h-14 items-center justify-between gap-3">
              <div>
                <p className="text-label">
                  <PartName part={part} />
                </p>
                {part === "rest" && (
                  <p className="text-micro text-ink-muted font-semibold">{m.goals_rest_hint()}</p>
                )}
              </div>
              {/* As wide as the field, so that long names break in the same place. */}
              <div className="flex w-26 flex-none justify-end pe-4">
                <Placeholder className="h-7 w-20" />
              </div>
            </div>
          </Row>
        ))}
      </div>
      {/* As tall as the button. */}
      <div className="mt-4 h-11" />
    </section>
  )
}

const SplitTitle = () => <h2 className="text-item mt-6 mb-3">{m.goals_split_title()}</h2>

/** The full name on a computer and the short one on a phone. */
function PartName({ part }: { part: Part }) {
  const [long, short] = {
    lunch: [m.goals_lunch_long(), m.goals_lunch()],
    dinner: [m.goals_dinner_long(), m.goals_dinner()],
    rest: [m.goals_rest_long(), m.goals_rest()],
  }[part]
  return (
    <>
      <span className="hidden sm:inline">{long}</span>
      <span className="sm:hidden">{short}</span>
    </>
  )
}

function Row({ part, children }: { part: Part; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3.5 py-2">
      <span
        aria-hidden="true"
        className={`size-3.5 flex-none rounded-[5px] ${PART_COLORS[part]}`}
      />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

/** Hidden from screen readers, because the rows below say the same. Without calories it is empty. */
function DayBar({ calories }: { calories: Calories | undefined }) {
  const parts = calories
    ? [
        { part: "rest" as const, name: m.goals_rest(), kcal: calories.leftKcal },
        { part: "lunch" as const, name: m.goals_lunch(), kcal: calories.meals.lunch.kcal },
        { part: "dinner" as const, name: m.goals_dinner(), kcal: calories.meals.dinner.kcal },
      ].filter(({ kcal }) => kcal > 0)
    : []

  return (
    <div aria-hidden="true" className="flex h-2.5 gap-1 sm:h-11">
      {parts.map(({ part, name, kcal }) => (
        <div
          key={part}
          style={{ flexGrow: kcal }}
          className={`text-micro flex min-w-0 basis-0 items-center rounded-full sm:rounded-sm sm:border-0 sm:px-3 ${PART_COLORS[part]}`}
        >
          <span className="hidden truncate tabular-nums sm:block">
            {name} · {formatWhole(kcal)}
          </span>
        </div>
      ))}
      {!calories && (
        <div className={`flex-1 rounded-full sm:rounded-sm sm:border-0 ${PART_COLORS.rest}`} />
      )}
    </div>
  )
}

function OverNotice({ calories }: { calories: Calories }) {
  const lunch = calories.meals.lunch.kcal
  const dinner = calories.meals.dinner.kcal
  const numbers = { total: formatWhole(lunch + dinner), over: formatWhole(calories.overKcal) }
  if (dinner === 0) return <Notice className="mt-2">{m.goals_over_lunch(numbers)}</Notice>
  if (lunch === 0) return <Notice className="mt-2">{m.goals_over_dinner(numbers)}</Notice>
  return <Notice className="mt-2">{m.goals_over_both(numbers)}</Notice>
}
