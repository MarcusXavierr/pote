import { getGramsRange, getTotals, type Pot, type PotFood } from "../../core/domain/pot"
import type { Food } from "../../core/domain/food"
import type { PotEdit } from "../../core/domain/potEditor"
import { m } from "../../paraglide/messages.js"
import { Button } from "../Button"
import { FoodSwatch } from "../FoodSwatch"
import { FoodValues } from "../FoodValues"
import { GramsStepper } from "./GramsStepper"

const MACROS = [
  ["protein", "carbs"],
  ["fat", "fiber"],
] as const

// Around it there is a container called `pot`. Below 42rem the controls go under the food, with the trash next
// to the name, and from there everything is one line. The window does not decide: at 1024px the list is narrower
// than on a tablet.
const AREAS =
  "grid-cols-[auto_minmax(0,1fr)_auto] [grid-template-areas:'swatch_name_remove''swatch_values_values''controls_controls_controls'] @2xl/pot:grid-cols-[auto_minmax(0,1fr)_auto_auto] @2xl/pot:[grid-template-areas:'swatch_name_controls_remove''swatch_values_controls_remove']"

type PotRowProps = {
  pot: Pot
  item: PotFood
  /** The one of the catalog, with the name and the color. */
  food: Food
  onEdit: (edit: PotEdit) => void
  onRemove: () => void
}

/** A food of the pot: its values, its grams, its lock and how to take it out. */
export function PotRow({ pot, item, food, onEdit, onRemove }: PotRowProps) {
  const { id, name } = food
  const totals = getTotals([item])
  const fiber = item.food.per100g.fiber === null ? null : totals.fiber
  return (
    <div
      data-food={id}
      className={`bg-surface focus:bg-brand-tint grid items-center gap-x-3 rounded-md p-4 transition-colors @max-[18.5rem]/pot:p-3 @2xl/pot:min-h-21 @2xl/pot:py-3.5 ${AREAS} ${item.locked ? "shadow-focus" : ""}`}
    >
      <FoodSwatch
        swatch={food.swatch}
        className="size-9 [grid-area:swatch] @max-[23rem]/pot:self-start @2xl/pot:size-10"
      />
      <p
        data-name
        className="text-body self-end leading-tight font-extrabold wrap-anywhere [grid-area:name]"
      >
        {name}
      </p>
      {/* It uses a part of the padding, so that four long values stay in one line on a phone. */}
      <div className="-me-2.5 mt-0.5 self-start [grid-area:values] @2xl/pot:me-0">
        <FoodValues values={{ ...totals, fiber }} macros={MACROS} />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 [grid-area:controls] @2xl/pot:mt-0 @2xl/pot:flex-nowrap @2xl/pot:gap-2">
        <GramsStepper
          name={name}
          grams={item.grams}
          range={getGramsRange(pot, id)}
          onStep={(by) => onEdit({ type: "step", id, by })}
          onType={(grams) => onEdit({ type: "typeGrams", id, grams })}
        />
        <LockButton
          name={name}
          locked={item.locked}
          onClick={() => onEdit({ type: "toggleLock", id })}
        />
      </div>
      {/* On a phone it hangs over the padding, so that a name of one line does not get taller. */}
      <Button
        variant="quiet"
        size="icon"
        icon="trash"
        aria-label={m.pot_remove_food({ food: name })}
        className="-my-3 -me-2.5 self-start [grid-area:remove] @2xl/pot:my-0 @2xl/pot:-ms-2 @2xl/pot:-me-2.5 @2xl/pot:self-center"
        onClick={onRemove}
      />
    </div>
  )
}

type LockButtonProps = { name: string; locked: boolean; onClick: () => void }

/** Its name is always the same, because `aria-pressed` says whether the food is locked. */
const LockButton = ({ name, locked, onClick }: LockButtonProps) => (
  <Button
    variant={locked ? "solid" : "quiet"}
    size="icon"
    icon={locked ? "lock" : "unlock"}
    aria-label={m.pot_lock_food({ food: name })}
    aria-pressed={locked}
    className="px-3.5"
    onClick={onClick}
  >
    {/* As wide as the longest text, so that the grams do not move. */}
    <span className="grid text-start *:[grid-area:1/1]">
      <span className={locked ? "" : "invisible"}>{m.pot_locked()}</span>
      <span className={locked ? "invisible" : ""}>{m.pot_unlocked()}</span>
    </span>
  </Button>
)
