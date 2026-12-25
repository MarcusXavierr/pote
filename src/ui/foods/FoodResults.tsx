import { AnimatePresence, useIsPresent } from "motion/react"
import * as motion from "motion/react-m"
import { type MouseEvent, type ReactNode, useId } from "react"
import type { Food } from "../../core/domain/food"
import type { FoodMatch } from "../../core/domain/searchFoods"
import { m } from "../../paraglide/messages.js"
import { getEnterTransition, getExitTransition } from "../animation"
import { FoodSwatch } from "../FoodSwatch"
import { formatTenth } from "../formatTenth"
import { formatWhole } from "../formatWhole"
import { Icon } from "../Icon"
import { MacroAmount } from "../MacroAmount"
import { Placeholder } from "../Placeholder"
import { useOpenLine } from "./useOpenLine"

const MAX_RESULTS = 20

const CARD = "bg-surface shadow-card overflow-hidden rounded-lg"
/** Between two foods, as wide as their content. */
const Divider = () => <div className="bg-line mx-4 h-px" />

/** The first foods found, as a list where one at a time is open. The first one starts open. */
export function FoodResults({ matches }: { matches: readonly FoodMatch[] }) {
  const { openId, root, toggle } = useOpenLine(matches[0]?.food.id)
  return (
    <div ref={root}>
      <div className={CARD}>
        <ul>
          {matches.slice(0, MAX_RESULTS).map((match, index) => (
            <Result
              key={match.food.id}
              match={match}
              isFirst={index === 0}
              isOpen={match.food.id === openId}
              onToggle={(event) => toggle(match.food.id, event.currentTarget)}
            />
          ))}
        </ul>
        {matches.length > MAX_RESULTS && (
          <>
            <Divider />
            <p className="text-support text-ink-muted px-4 py-3">
              {m.foods_showing({
                shown: formatWhole(MAX_RESULTS),
                total: formatWhole(matches.length),
              })}
            </p>
          </>
        )}
      </div>
    </div>
  )
}

/** The card while the foods are being downloaded: an open result and two lines. */
export function LoadingFoodResults() {
  return (
    <div className={CARD}>
      <div className="p-4">
        <LoadingLine swatch="size-12" />
        <Placeholder className="mt-4 h-14 w-full" />
      </div>
      <Divider />
      <div className="px-4 py-3">
        <LoadingLine swatch="size-9" />
      </div>
      <Divider />
      <div className="px-4 py-3">
        <LoadingLine swatch="size-9" />
      </div>
    </div>
  )
}

const LoadingLine = ({ swatch }: { swatch: string }) => (
  <div className="flex items-center gap-3">
    <Placeholder className={`flex-none ${swatch}`} />
    <div className="flex flex-1 flex-col gap-1.5">
      <Placeholder className="h-4 w-3/5" />
      <Placeholder className="h-3 w-2/5" />
    </div>
  </div>
)

type ResultProps = {
  match: FoodMatch
  isFirst: boolean
  isOpen: boolean
  onToggle: (event: MouseEvent<HTMLButtonElement>) => void
}

function Result({ match: { food, aliases }, isFirst, isOpen, onToggle }: ResultProps) {
  const valuesId = useId()
  const { kcal, protein, carbs, fiber } = food.per100g
  return (
    <li className="relative overflow-clip">
      {!isFirst && <Divider />}
      <div className="flex items-center">
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={isOpen ? valuesId : undefined}
          onClick={onToggle}
          // The card cuts what is outside it, so the focus ring goes inside.
          className={`hover:bg-surface-sunken grid min-h-11 min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] gap-x-3 ps-4 pe-3 text-start transition-colors focus-visible:rounded-lg focus-visible:-outline-offset-2 ${isOpen ? "py-4" : "py-3"}`}
        >
          <FoodSwatch
            swatch={food.swatch}
            className={`origin-top-left self-center ${isOpen ? "size-12" : "size-9"}`}
          />
          <span data-text className="origin-top-left self-center">
            <span
              className={`block pe-5 ${isOpen ? "text-body leading-tight font-extrabold" : "text-label font-bold"}`}
            >
              {food.name}
              {aliases.length > 0 && (
                <span className="text-ink-muted"> · {aliases.join(" · ")}</span>
              )}
              {/* It hangs over the padding and takes no width, so it is never alone on a line. */}
              <Icon
                name="chevron-down"
                size={16}
                className={`text-ink-muted ms-1 -me-5 inline align-[-0.2em] transition-transform motion-reduce:transition-none ${isOpen ? "rotate-180" : ""}`}
              />
            </span>
            {isOpen ? (
              <span className="text-micro text-ink-muted block font-semibold">
                {m.foods_per_100g()}
              </span>
            ) : (
              <span className="text-micro text-ink-muted flex flex-wrap gap-x-1.5 font-semibold tabular-nums">
                <span>{m.kcal_amount({ kcal: formatWhole(kcal) })}</span>{" "}
                <MacroAmount macro="protein" grams={protein} />{" "}
                <MacroAmount macro="carbs" grams={carbs} />{" "}
                <MacroAmount macro="fiber" grams={fiber} />
              </span>
            )}
          </span>
        </button>
      </div>
      <AnimatePresence initial={false}>
        {isOpen && <Values key="values" id={valuesId} per100g={food.per100g} />}
      </AnimatePresence>
    </li>
  )
}

function Values({ id, per100g }: { id: string; per100g: Food["per100g"] }) {
  const { kcal, protein, carbs, fat, fiber } = per100g
  const isPresent = useIsPresent()
  return (
    // Equal columns, except when a text such as "sem dado" needs more room than its share.
    <motion.dl
      id={id}
      // While it closes it is only a picture: nobody reaches it, and it takes no room.
      inert={!isPresent}
      aria-hidden={!isPresent}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: getEnterTransition() }}
      exit={{ opacity: 0, transition: getExitTransition() }}
      className={`grid grid-cols-[repeat(5,1fr)] gap-1.5 px-4 pb-4 ${isPresent ? "" : "absolute inset-x-0"}`}
    >
      <Chip label={m.unit_kcal()} tint="bg-surface-sunken">
        {formatWhole(kcal)}
      </Chip>
      <Chip label={m.foods_protein()} tint="bg-macro-protein-tint">
        {formatTenth(protein)}
      </Chip>
      <Chip label={m.foods_carbs()} tint="bg-macro-carb-tint">
        {formatTenth(carbs)}
      </Chip>
      <Chip label={m.foods_fat()} tint="bg-macro-fat-tint">
        {formatTenth(fat)}
      </Chip>
      <Chip label={m.foods_fiber()} tint="bg-macro-fiber-tint">
        {fiber === null ? (
          <span className="text-micro">{m.foods_no_data()}</span>
        ) : (
          formatTenth(fiber)
        )}
      </Chip>
    </motion.dl>
  )
}

type ChipProps = { label: string; tint: string; children: ReactNode }

/** The number is above its label on the screen, and after it for a screen reader. */
const Chip = ({ label, tint, children }: ChipProps) => (
  <div
    className={`flex flex-col-reverse justify-between rounded-sm px-1 py-2 text-center whitespace-nowrap ${tint}`}
  >
    <dt className="text-micro text-ink-muted">{label}</dt>
    <dd className="text-body leading-tight font-extrabold tabular-nums">{children}</dd>
  </div>
)
