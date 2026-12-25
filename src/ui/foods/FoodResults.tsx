import { AnimatePresence, useIsPresent } from "motion/react"
import * as motion from "motion/react-m"
import { type MouseEvent, type ReactNode, useId } from "react"
import type { Food } from "../../core/domain/food"
import type { FoodMatch } from "../../core/domain/searchFoods"
import { m } from "../../paraglide/messages.js"
import { getEnterTransition, getExitTransition } from "../animation"
import { Button } from "../Button"
import { FoodSwatch } from "../FoodSwatch"
import { FoodValues } from "../FoodValues"
import { formatTenth } from "../formatTenth"
import { formatWhole } from "../formatWhole"
import { Icon } from "../Icon"
import { Placeholder } from "../Placeholder"
import { useOpenLine } from "./useOpenLine"

const MAX_RESULTS = 20
const MACROS = [["protein", "carbs"], ["fiber"]] as const

const CARD = "bg-surface shadow-card @container/results overflow-hidden rounded-lg"
/** Between two foods, as wide as their content. */
const Divider = () => <div className="bg-line mx-4 h-px" />

export type PotOfSearch = {
  has: (id: string) => boolean
  add: (food: Food) => void
  /** Takes the person to a food that is already in the pot. */
  show: (id: string) => void
}

type FoodResultsProps = { matches: readonly FoodMatch[]; pot: PotOfSearch | undefined }

/** The first foods found, as a list where one at a time is open. The first one starts open. */
export function FoodResults({ matches, pot }: FoodResultsProps) {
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
              pot={pot}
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
  pot: PotOfSearch | undefined
}

function Result({ match: { food, aliases }, isFirst, isOpen, onToggle, pot }: ResultProps) {
  const valuesId = useId()
  return (
    <li className="relative overflow-clip">
      {!isFirst && <Divider />}
      {/* The whole line, or the color would end in the middle, beside the button that adds. */}
      {/* On a touch screen, the hover would stay after the tap. */}
      <div className="[@media(hover:hover)]:has-[[aria-expanded]:hover]:bg-surface-sunken flex items-center transition-colors">
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={isOpen ? valuesId : undefined}
          onClick={onToggle}
          // The card cuts what is outside it, so the focus ring goes inside.
          className={`grid min-h-11 min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] gap-x-3 ps-4 text-start focus-visible:rounded-lg focus-visible:-outline-offset-2 ${isOpen ? "py-4" : "py-3"}`}
        >
          <FoodSwatch
            swatch={food.swatch}
            className={`row-span-2 origin-top-left self-center ${isOpen ? "size-12" : "size-9"}`}
          />
          <span className="flex items-start self-end">
            <span
              data-text
              className={`flex-1 ${isOpen ? "text-body leading-tight font-extrabold" : "text-label font-bold"}`}
            >
              {food.name}
              {aliases.length > 0 && (
                <span className="text-ink-muted"> · {aliases.join(" · ")}</span>
              )}
            </span>
            {/* On the right, in the same place in every line. */}
            <span data-text="end" className="ms-1 me-1.5 flex h-5 items-center">
              <Icon
                name="chevron-down"
                size={16}
                className={`text-ink-muted transition-transform motion-reduce:transition-none ${isOpen ? "rotate-180" : ""}`}
              />
            </span>
          </span>
          <span data-text className="self-start">
            {isOpen ? (
              <span className="text-micro text-ink-muted block font-semibold">
                {m.foods_per_100g()}
              </span>
            ) : (
              <FoodValues values={food.per100g} macros={MACROS} />
            )}
          </span>
        </button>
        <div data-text="end" className="me-4 flex-none">
          <AddButton food={food} isOpen={isOpen} pot={pot} />
        </div>
      </div>
      <AnimatePresence initial={false}>
        {isOpen && <Values key="values" id={valuesId} per100g={food.per100g} />}
      </AnimatePresence>
    </li>
  )
}

type AddButtonProps = { food: Food; isOpen: boolean; pot: PotOfSearch | undefined }

/** Puts the food in the pot, or goes to it when it is already there. With room, the open food says so. */
function AddButton({ food, isOpen, pot }: AddButtonProps) {
  const isInPot = pot?.has(food.id)
  const notInPot = isOpen ? "solid" : "tint"
  return (
    <Button
      variant={isInPot ? "tonal" : notInPot}
      size="icon"
      icon={isInPot ? "check" : "plus"}
      aria-label={(isInPot ? m.foods_in_pot : m.foods_add_food)({ food: food.name })}
      aria-disabled={!pot}
      className={isOpen ? "sm:@min-[19.5rem]/results:px-[18px]" : ""}
      onClick={() => (isInPot ? pot?.show(food.id) : pot?.add(food))}
    >
      {isOpen && (
        <span className="hidden sm:@min-[19.5rem]/results:inline">
          {isInPot ? m.pot_title() : m.foods_add()}
        </span>
      )}
    </Button>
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
