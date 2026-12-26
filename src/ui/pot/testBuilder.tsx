import { expect } from "vitest"
import { page, userEvent } from "vitest/browser"
import type { Food } from "../../core/domain/food"
import type { Goals } from "../../core/domain/goals"
import type { SavedDraft, SavedPot } from "../../core/domain/potEditor"
import type { PotDraftStore } from "../../core/ports/PotDraftStore"
import type { Ports } from "../ports"
import { renderWithPorts } from "../renderWithPorts"
import { PotBuilder } from "./PotBuilder"
import { FOODS } from "./testFoods"

export const kcal = page.getByRole("textbox", { name: "Calorias do pote" })
export const search = page.getByRole("searchbox", { name: "Buscar alimento" })
export const list = page.getByRole("region", { name: "No pote" })
export const undo = page.getByRole("button", { name: "Desfazer" })
export const toast = page.getByRole("alert")

const getButton = (action: string, { name }: Food) =>
  page.getByRole("button", { name: `${action} ${name}`, exact: true })

export const getGrams = ({ name }: Food) => page.getByRole("textbox", { name: `Gramas de ${name}` })
export const getLock = (food: Food) => getButton("Fixo:", food)
export const getRemove = ({ name }: Food) =>
  page.getByRole("button", { name: `Tirar ${name} do pote` })
export const getLess = (food: Food) => getButton("Menos 5 g de", food)
export const getMore = (food: Food) => getButton("Mais 5 g de", food)
export const getAdd = (food: Food) => getButton("Pôr no pote:", food)
export const getInPot = (food: Food) => getButton("No pote:", food)

export function createStore(stored: SavedDraft | null = null): PotDraftStore {
  let saved = stored
  return {
    read: async () => saved,
    save: async (draft) => {
      saved = draft
    },
  }
}

export const withGoals = (goals: Goals) => ({
  goalsStore: { read: async () => goals, save: async () => {} },
})

/** It gives the history, which has the address. */
export async function openBuilder(
  ports: Partial<Ports> = {},
  foods: Food[] = FOODS,
  address = "/"
) {
  const { history } = await renderWithPorts(
    <PotBuilder />,
    { foodCatalog: { sources: [], load: async () => foods }, ...ports },
    address
  )
  return history
}

export async function add(...foods: Food[]) {
  for (const food of foods) {
    await search.fill(food.name)
    await getAdd(food).click()
    await expect.element(getGrams(food)).toBeInTheDocument()
  }
}

/** Types in one of the fields of the page, and applies it. */
export async function type(field: typeof kcal, text: string) {
  await field.fill(text)
  await userEvent.keyboard("{Enter}")
}

/** An unlocked pot of 650 kcal with these grams, as it is saved. */
export const createSaved = (foods: readonly (readonly [Food, number])[]): SavedPot => ({
  kcal: 650,
  kcalTyped: false,
  proteinPerKcal: 0.075,
  foods: foods.map(([{ id }, grams]) => ({ id, grams, locked: false, moved: false, base: grams })),
})
