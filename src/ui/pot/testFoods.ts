import type { Food } from "../../core/domain/food"

const createFood = (food: Pick<Food, "id" | "name" | "group" | "swatch" | "per100g">): Food => ({
  aliases: [],
  hasCookedVersion: false,
  isCookingFat: food.group === "fat",
  ...food,
})

// Real foods, with the values of the dataset.
export const CHICKEN = createFood({
  id: "taco:410",
  name: "Peito de frango sem pele, grelhado",
  group: "protein",
  swatch: "chicken",
  per100g: { kcal: 159, protein: 32, carbs: 0, fat: 2.5, fiber: 0 },
})
export const RICE = createFood({
  id: "taco:3",
  name: "Arroz branco, cozido",
  group: "starch",
  swatch: "rice",
  per100g: { kcal: 128, protein: 2.5, carbs: 28.1, fat: 0.2, fiber: 1.6 },
})
export const BEANS = createFood({
  id: "taco:561",
  name: "Feijão carioca, cozido",
  group: "beans",
  swatch: "lentil",
  per100g: { kcal: 76, protein: 4.8, carbs: 13.6, fat: 0.5, fiber: 8.5 },
})
export const BROCCOLI = createFood({
  id: "taco:100",
  name: "Brócolis, cozido",
  group: "vegetable",
  swatch: "greens",
  per100g: { kcal: 25, protein: 2.1, carbs: 4.4, fat: 0.5, fiber: 3.4 },
})
export const CARROT = createFood({
  id: "taco:109",
  name: "Cenoura, cozida",
  group: "vegetable",
  swatch: "carrot",
  per100g: { kcal: 30, protein: 0.8, carbs: 6.7, fat: 0.2, fiber: 2.6 },
})
export const GROUND_BEEF = createFood({
  id: "taco:326",
  name: "Acém moído, cozido",
  group: "protein",
  swatch: "beef",
  per100g: { kcal: 212, protein: 26.7, carbs: 0, fat: 10.9, fiber: 0 },
})
export const OIL = createFood({
  id: "taco:260",
  name: "Azeite de oliva extra virgem",
  group: "fat",
  swatch: "avocado",
  per100g: { kcal: 884, protein: 0, carbs: 0, fat: 100, fiber: 0 },
})
/** Nobody measured its fiber, and its name is as long as they get. */
export const LONG = createFood({
  id: "test:long",
  name: "Margarina com sal, óleo interesterificado (65% de gordura)",
  group: "fat",
  swatch: "butter",
  per100g: { kcal: 596, protein: 0, carbs: 0, fat: 67.4, fiber: null },
})

export const FOODS = [CHICKEN, RICE, BEANS, BROCCOLI, CARROT, GROUND_BEEF, OIL, LONG]
