import { getTotals, type PotFood } from "../../core/domain/pot"
import { m } from "../../paraglide/messages.js"
import { formatWhole } from "../formatWhole"

/**
 * The grams and calories of a food of the pot, in one line. In a narrow block that is tall enough, the calories go to
 * a second line. In the others, what does not fit disappears, first the calories and then the grams: a cut number
 * would be a wrong number.
 */
export function FoodAmount({ item }: { item: PotFood }) {
  const { grams, kcal } = getTotals([item])
  return (
    <span className="block overflow-hidden">
      {/*
       * Everything starts 0.85em to the left, the width of " · ", and the grams go back. So the dot is out of sight
       * when the calories start a line. The empty item before the grams makes them wrap too, where only one line shows.
       */}
      <span className="-ms-[0.85em] flex h-[1lh] flex-wrap overflow-hidden whitespace-pre tabular-nums before:h-[1lh] [@container(width>=72px)_and_(height>=72px)]:h-auto [@container(width>=72px)_and_(height>=72px)]:before:hidden">
        <span className="ps-[0.85em]">
          {formatWhole(grams)} {m.unit_grams()}
        </span>
        <span> · {m.kcal_amount({ kcal: formatWhole(kcal) })}</span>
      </span>
    </span>
  )
}
