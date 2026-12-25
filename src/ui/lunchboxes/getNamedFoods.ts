import type { Food } from "../../core/domain/food"
import type { Pot } from "../../core/domain/pot"

/** The foods of a pot in the order of the list, with what the screen needs to write and draw them. */
export const getNamedFoods = (pot: Pot, foods: ReadonlyMap<string, Food>) =>
  pot.foods.flatMap(({ food: { id }, grams }) => {
    const food = foods.get(id)
    return food ? [{ id, name: food.name, swatch: food.swatch, grams }] : []
  })
