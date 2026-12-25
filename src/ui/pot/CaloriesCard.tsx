import type { ReactNode } from "react"
import { getTotals, type Pot, startPot } from "../../core/domain/pot"
import { m } from "../../paraglide/messages.js"
import { Field } from "../Field"
import { formatTenth } from "../formatTenth"
import { formatWhole } from "../formatWhole"
import { WhileReading } from "../WhileReading"
import { useNumberDraft } from "./useNumberDraft"

const MAX_KCAL = 9999

type CaloriesCardProps = {
  pot: Pot
  onTypeKcal: (kcal: number) => void
}

/** The calories of the pot, which are a field, with its nutrients. */
export function CaloriesCard({ pot, onTypeKcal }: CaloriesCardProps) {
  const field = useNumberDraft({
    // What was typed, and not the sum of the rounded grams, which can be 1 kcal away.
    value: pot.kcal,
    isValid: (typed) => typed >= 1 && typed <= MAX_KCAL,
    onCommit: onTypeKcal,
  })
  const { protein, carbs, fat, fiber, fiberIncomplete } = getTotals(pot.foods)
  return (
    <CardFrame
      kcal={
        <Field
          {...field}
          look="heroOnBuilder"
          label={m.pot_kcal()}
          unit={m.unit_kcal()}
          autoComplete="off"
        />
      }
      nutrients={{
        protein: formatWhole(protein),
        carbs: formatWhole(carbs),
        fat: formatTenth(fat),
        fiber: formatTenth(fiber),
      }}
      fiberIncomplete={fiberIncomplete}
    />
  )
}

/** The card while the pot is being read. */
export function LoadingCaloriesCard() {
  const zero = <WhileReading className="h-4 w-8 align-middle">{formatWhole(0)}</WhileReading>
  return (
    <CardFrame
      kcal={
        <>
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
        </>
      }
      nutrients={{ protein: zero, carbs: zero, fat: zero, fiber: zero }}
      fiberIncomplete={false}
    />
  )
}

type CardFrameProps = {
  kcal: ReactNode
  nutrients: Record<"protein" | "carbs" | "fat" | "fiber", ReactNode>
  /** The fiber is a minimum, because nobody measured it in one of the foods. */
  fiberIncomplete: boolean
}

function CardFrame({ kcal, nutrients, fiberIncomplete }: CardFrameProps) {
  return (
    <section className="bg-surface shadow-card grid content-start gap-4 rounded-xl p-5 sm:p-7">
      <div>{kcal}</div>
      <dl className="grid grid-cols-3 gap-2 lg:mt-2 lg:grid-cols-1">
        <Nutrient
          name={m.goals_protein()}
          dot="bg-macro-protein"
          look={`${CARD} bg-macro-protein-tint text-macro-protein-ink`}
        >
          {nutrients.protein}
        </Nutrient>
        <Nutrient
          name={m.pot_carbs()}
          dot="bg-macro-carb"
          look={`${CARD} bg-macro-carb-tint text-macro-carb-ink`}
        >
          {nutrients.carbs}
        </Nutrient>
        <Nutrient
          name={m.goals_fat()}
          dot="bg-macro-fat"
          look={`${CARD} bg-macro-fat-tint text-macro-fat-ink`}
        >
          {nutrients.fat}
        </Nutrient>
        <Nutrient
          name={m.goals_fiber()}
          dot="bg-macro-fiber"
          look={`${STRIP} bg-surface-sunken text-macro-fiber-ink`}
          prefix={fiberIncomplete && m.goals_fiber_at_least()}
        >
          {nutrients.fiber}
        </Nutrient>
      </dl>
    </section>
  )
}

// Below `lg`. From there every nutrient is a row.
const CARD = "flex-col [--number:1.375rem]"
const STRIP =
  "col-span-3 min-h-11 items-center justify-between gap-3 [--number:1rem] [&_dd]:text-ink-muted"

type NutrientProps = {
  name: string
  dot: string
  /** Its shape and colors below `lg`. */
  look: string
  prefix?: ReactNode
  children: ReactNode
}

const Nutrient = ({ name, dot, look, prefix, children }: NutrientProps) => (
  <div
    className={`flex rounded-md px-3 py-2.5 lg:col-span-1 lg:min-h-0 lg:flex-row lg:items-center lg:justify-between lg:gap-3 lg:bg-transparent lg:p-0 lg:text-ink ${look}`}
  >
    <dt className="text-support lg:text-body flex items-center gap-2 font-bold">
      <span aria-hidden="true" className={`hidden size-2 rounded-full lg:block ${dot}`} />
      {name}
    </dt>
    <dd className="text-support lg:text-body lg:text-ink-muted font-bold whitespace-nowrap tabular-nums">
      {prefix && <>{prefix} </>}
      <span className="text-ink lg:text-body text-(length:--number) leading-tight font-black lg:font-extrabold">
        {children}
      </span>{" "}
      {m.unit_grams()}
    </dd>
  </div>
)
