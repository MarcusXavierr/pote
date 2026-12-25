import type { LunchboxMeal } from "../../core/domain/lunchbox"
import { m } from "../../paraglide/messages.js"

const NAMES = {
  lunch: m.goals_lunch,
  dinner: m.goals_dinner,
  any: m.lunchbox_any_meal,
}

/** In the language of the page. Only while rendering. */
export const getMealName = (meal: LunchboxMeal) => NAMES[meal]()
