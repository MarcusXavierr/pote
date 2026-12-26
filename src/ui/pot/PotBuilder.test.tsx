import { describe, expect, onTestFinished, test, vi } from "vitest"
import { page } from "vitest/browser"
import type { Food } from "../../core/domain/food"
import { DEFAULT_GOALS } from "../../core/domain/goals"
import type { SavedPot } from "../../core/domain/potEditor"
import { createLunchboxes } from "../lunchboxes/testLunchboxes"
import { createSlow, expectEasyToTouch, expectEnoughContrast, press, returnToTab } from "../testing"
import {
  add,
  createSaved,
  createStore,
  getAdd,
  getGrams,
  getInPot,
  getLess,
  getLock,
  getMore,
  getRemove,
  kcal,
  list,
  openBuilder,
  search,
  toast,
  type,
  undo,
  withGoals,
} from "./testBuilder"
import { BEANS, CHICKEN, FOODS, LONG, RICE } from "./testFoods"

const EMPTY = "Seu pote está vazio. Busque um alimento pra começar."
const DIVIDING = "Conforme você põe alimentos, os gramas se dividem sozinhos."
const ADJUSTING = "Mudou um? Os outros se ajustam pra manter as calorias."
const LOCKED_FULL = "Os travados já usam todas as calorias."
const UNREADABLE = "Não deu pra ler seu pote salvo."

const searchTitle = page.getByRole("heading", { name: "Adicionar ao pote" })
const listTitle = page.getByRole("heading", { name: "No pote" })
const rows = list.getByRole("listitem")
/** What takes the focus when the search shows a food of the pot. */
const getRow = ({ id }: Food) => list.element().querySelector<HTMLElement>(`[data-food="${id}"]`)

const failToSave = () => Promise.reject(new Error("full"))

/** The foods in the order of the list, with their grams. */
async function expectPot(expected: readonly (readonly [Food, number])[]) {
  for (const [food, grams] of expected) {
    await expect.element(getGrams(food)).toHaveValue(String(grams))
  }
  const names = rows.elements().map((row) => row.querySelector("[data-name]")?.textContent)
  expect(names).toEqual(expected.map(([{ name }]) => name))
}

const THREE = [
  [BEANS, 158],
  [RICE, 282],
  [CHICKEN, 107],
] as const

test("a pot keeps its calories through adding, changing, removing and undoing", async () => {
  await openBuilder()
  await expect.element(page.getByText(EMPTY)).toBeVisible()
  await expect.element(undo).toHaveAttribute("aria-disabled", "true")

  const steps = [
    { act: () => add(CHICKEN), pot: [[CHICKEN, 409]], line: DIVIDING },
    {
      act: () => add(RICE),
      pot: [
        [RICE, 353],
        [CHICKEN, 125],
      ],
      line: ADJUSTING,
    },
    { act: () => add(BEANS), pot: THREE, line: ADJUSTING },
    {
      act: () => type(getGrams(RICE), "200"),
      pot: [
        [BEANS, 215],
        [RICE, 200],
        [CHICKEN, 145],
      ],
      line: ADJUSTING,
    },
    {
      act: () => getRemove(BEANS).click(),
      pot: [
        [RICE, 267],
        [CHICKEN, 194],
      ],
      line: ADJUSTING,
    },
  ] as const
  for (const { act, pot, line } of steps) {
    await act()
    await expectPot(pot)
    await expect.element(page.getByText(line)).toBeVisible()
    await expect.element(kcal).toHaveValue("650")
  }

  for (const { pot, line } of steps.toReversed().slice(1)) {
    await undo.click()
    await expectPot(pot)
    await expect.element(page.getByText(line)).toBeVisible()
    await expect.element(kcal).toHaveValue("650")
  }
  await undo.click()
  await expect.element(page.getByText(EMPTY)).toBeVisible()
  await expect.element(undo).toHaveAttribute("aria-disabled", "true")
})

test("a locked food moves only when the person moves it", async () => {
  await openBuilder()
  await add(CHICKEN, RICE, BEANS)
  await expect.element(getLock(CHICKEN)).toHaveAttribute("aria-pressed", "false")
  await expect.element(getLock(CHICKEN)).toMatchTextContent("Livre")
  await getLock(CHICKEN).click()
  await expect.element(getLock(CHICKEN)).toHaveAttribute("aria-pressed", "true")

  await type(getGrams(RICE), "200")
  await expectPot([
    [BEANS, 295],
    [RICE, 200],
    [CHICKEN, 107],
  ])
  await undo.click()
  await type(kcal, "800")
  await expectPot([
    [BEANS, 207],
    [RICE, 369],
    [CHICKEN, 107],
  ])

  await type(kcal, "100")
  await expect.element(toast).toMatchTextContent("Os travados já passam disso.")
  await expect.element(kcal).toHaveValue("800")

  await getLock(CHICKEN).click()
  await expect.element(getLock(CHICKEN)).toHaveAttribute("aria-pressed", "false")
  await undo.click()
  await expect.element(getLock(CHICKEN)).toHaveAttribute("aria-pressed", "true")
  // The calories, and then the lock itself.
  await undo.click()
  await expect.element(kcal).toHaveValue("650")
  await undo.click()
  await expect.element(getLock(CHICKEN)).toHaveAttribute("aria-pressed", "false")
})

describe("the limits", () => {
  test("more than fits gives the maximum, and the others stay at 0 g", async () => {
    await openBuilder()
    await add(CHICKEN, RICE, BEANS)
    await type(getGrams(CHICKEN), "900")
    await expectPot([
      [BEANS, 0],
      [RICE, 0],
      [CHICKEN, 409],
    ])
    await expect
      .element(toast)
      .toMatchTextContent("O máximo que cabe é 409 g. Pra pôr mais, aumente as calorias.")
    await expect.element(getLess(BEANS)).toHaveAttribute("aria-disabled", "true")
    await expect.element(getMore(CHICKEN)).toHaveAttribute("aria-disabled", "true")
  })

  test("a food alone cannot change, and 0 or too much say why", async () => {
    await openBuilder()
    await add(CHICKEN)
    await expect.element(getLess(CHICKEN)).toHaveAttribute("aria-disabled", "true")
    await expect.element(getMore(CHICKEN)).toHaveAttribute("aria-disabled", "true")

    await type(getGrams(CHICKEN), "0")
    await expect.element(toast).toMatchTextContent("pelo menos um alimento com gramas")
    await expect.element(getGrams(CHICKEN)).toHaveValue("409")
    await type(getGrams(CHICKEN), "500")
    await expect.element(toast).toMatchTextContent("O máximo que cabe é 409 g.")
  })

  test("the same refused change says why again", async () => {
    await openBuilder()
    await add(CHICKEN)
    await type(getGrams(CHICKEN), "0")
    await toast.getByRole("button", { name: "Fechar" }).click()
    await expect.element(toast).not.toBeInTheDocument()
    await type(getGrams(CHICKEN), "0")
    await expect.element(toast).toBeVisible()
  })

  test("an empty or invalid number goes back with no toast", async () => {
    await openBuilder()
    await add(CHICKEN)
    for (const text of ["", "abc"]) {
      await type(getGrams(CHICKEN), text)
      await expect.element(getGrams(CHICKEN)).toHaveValue("409")
    }
    for (const text of ["", "abc", "0", "10000", "2.100"]) {
      await type(kcal, text)
      await expect.element(kcal).toHaveValue("650")
    }
    await expect.element(toast).not.toBeInTheDocument()
  })

  test("with every other food locked, a change is refused", async () => {
    await openBuilder()
    await add(CHICKEN, RICE)
    await getLock(RICE).click()
    await type(getGrams(CHICKEN), "100")
    await expect.element(toast).toMatchTextContent("Nenhum outro alimento pode se ajustar.")
    await expect.element(getGrams(CHICKEN)).toHaveValue("125")
  })

  test("locked foods that do not reach the calories say how much they have", async () => {
    await openBuilder()
    await add(CHICKEN)
    await getLock(CHICKEN).click()
    await expect.element(page.getByText(LOCKED_FULL)).toBeVisible()
    await type(kcal, "800")
    const line = page.getByText("Os alimentos somam 650 kcal. Ponha mais um ou destrave.")
    await expect.element(line).toBeVisible()
    await expect.element(kcal).toHaveValue("800")
    await expectEnoughContrast()
  })
})

describe("saving the pot as a lunchbox", () => {
  const save = page
    .getByRole("region", { name: "Calorias do pote" })
    .getByRole("button", { name: "Salvar marmita", exact: true })
  const dialog = page.getByRole("dialog", { name: "Salvar marmita" })
  const name = dialog.getByRole("textbox", { name: "Nome da marmita" })
  const submit = dialog.getByRole("button", { name: "Salvar marmita", exact: true })
  const closeButton = dialog.getByRole("button", { name: "Fechar", exact: true }).first()

  test("a number still being typed is applied first, and what did not fit is explained", async () => {
    const lunchboxStore = createLunchboxes()
    await openBuilder({ lunchboxStore })
    await type(kcal, "560")
    await add(CHICKEN, RICE, BEANS)
    await getGrams(CHICKEN).fill("400")
    await save.click()
    await expect.element(dialog.getByText("352 g", { exact: true })).toBeVisible()
    await expect.element(dialog.getByText("0 g", { exact: true })).toHaveLength(2)
    await expect.element(toast).toMatchTextContent("O máximo que cabe é 352 g.")
    expect(dialog.element().contains(toast.element())).toBe(true)
    expect(lunchboxStore.saved).toEqual([])
  })

  test("needs a pot that weighs something", async () => {
    await openBuilder()
    await expect.element(save).toBeDisabled()
    await add(CHICKEN, RICE)
    await expect.element(save).toBeEnabled()
    // A food at 0 g, locked and alone.
    await type(getGrams(CHICKEN), "0")
    await getLock(CHICKEN).click()
    await getRemove(RICE).click()
    await expect.element(getGrams(CHICKEN)).toHaveValue("0")
    await expect.element(save).toBeDisabled()
    await expectEnoughContrast()
  })

  test("leaves the same pot, and nothing to undo", async () => {
    await openBuilder()
    await type(kcal, "800")
    await add(CHICKEN, RICE)
    await save.click()
    await name.fill("Frango")
    await submit.click()
    await expect.element(page.getByText("Marmita salva.")).toBeVisible()
    await expect.element(kcal).toHaveValue("800")
    await expect.element(getGrams(RICE)).toBeVisible()
    await expect.element(undo).toHaveAttribute("aria-disabled", "true")
  })

  test("a tap while the dialog closes opens a clean one", async () => {
    await openBuilder({ potDraftStore: createStore(createSaved([[RICE, 508]])) })
    await save.click()
    await name.fill("Frango")
    press(closeButton)
    const closing = document.querySelector("dialog")
    // It stops halfway.
    await expect.poll(() => closing?.open).toBe(false)
    const movement = closing?.getAnimations({ subtree: true }) ?? []
    for (const animation of movement) animation.pause()
    expect(movement).not.toHaveLength(0)
    await save.click()
    await expect.element(name).toHaveValue("")
    for (const animation of movement) animation.finish()
    await expect.element(name).toHaveFocus()
    expect(document.querySelectorAll("dialog")).toHaveLength(1)
  })
})

describe("the calories card", () => {
  test("starts with the calories of the goals", async () => {
    await openBuilder(withGoals({ ...DEFAULT_GOALS, dailyKcal: 3000 }))
    await expect.element(kcal).toHaveValue("930")
  })

  test("goals that cannot be read count as no goals", async () => {
    await openBuilder({
      goalsStore: { read: () => Promise.reject(new Error("damaged")), save: async () => {} },
    })
    await expect.element(kcal).toHaveValue("650")
  })

  test("shows the weight and the four nutrients, with a decimal only for fat and fiber", async () => {
    await openBuilder()
    await add(CHICKEN, RICE, BEANS)
    // 158 g of beans, 282 g of rice and 107 g of chicken.
    await expect.element(page.getByText("Peso do pote: 547 g")).toBeVisible()
    const names = page.getByRole("term").elements()
    const values = page.getByRole("definition").elements()
    expect(names.map((name, index) => [name.textContent, values[index]?.textContent])).toEqual([
      ["Proteína", "49 g de ~49 g de cerca de 49 g"],
      ["Carbo", "101 g de ~73 g de cerca de 73 g"],
      ["Gordura", "4 g de ~18 g de cerca de 18 g"],
      ["Fibras", "17,9 g de ~9 g de cerca de 9 g"],
    ])
    await expectEnoughContrast()
  })

  test("fiber that nobody measured is said in the food, and the total has only the others", async () => {
    await openBuilder()
    await add(RICE, LONG)
    const fiber = page.getByRole("definition").nth(3)
    await expect.element(fiber).toMatchTextContent(/^[\d,]+ g de ~9 g de cerca de 9 g$/)
    await expect.element(rows.filter({ hasText: LONG.name })).toMatchTextContent("fibra sem dado")
  })

  test("typed calories survive the removal of the last food", async () => {
    await openBuilder()
    await type(kcal, "1200")
    await add(RICE)
    await getRemove(RICE).click()
    await expect.element(page.getByText(EMPTY)).toBeVisible()
    await expect.element(kcal).toHaveValue("1200")
  })
})

describe("the list", () => {
  test("taps in a row on + are one undo", async () => {
    await openBuilder()
    await add(CHICKEN, RICE)
    for (let tap = 0; tap < 3; tap++) await getMore(CHICKEN).click()
    await expect.element(getGrams(CHICKEN)).toHaveValue("140")
    await undo.click()
    await expect.element(getGrams(CHICKEN)).toHaveValue("125")
  })

  test("a click on another row lands after typing in one", async () => {
    await openBuilder()
    await add(CHICKEN, RICE, BEANS)
    await getGrams(RICE).fill("200")
    await getMore(CHICKEN).click()
    await expect.element(getGrams(RICE)).not.toHaveValue("282")
    await expect.element(getGrams(CHICKEN)).toHaveValue("150")
  })

  test("the foods show their calories and the four macros, and everything is easy to touch", async () => {
    await openBuilder()
    await add(CHICKEN, RICE, BEANS)
    await getLock(CHICKEN).click()
    const rice = rows.filter({ hasText: RICE.name })
    for (const text of ["361 kcal", "7,1 g", "79,2 g", "0,6 g", "4,5 g"]) {
      await expect.element(rice).toMatchTextContent(text)
    }
    for (const [food] of THREE) {
      const parts = [getGrams, getLess, getMore, getLock, getRemove].map((get) => get(food))
      expectEasyToTouch(parts)
    }
    expectEasyToTouch([undo, kcal])
    await expectEnoughContrast()
  })

  test("after removing, the focus goes to the title of the list", async () => {
    await openBuilder()
    await add(CHICKEN, RICE)
    await getRemove(RICE).click()
    await expect.element(getGrams(RICE)).not.toBeInTheDocument()
    await expect.element(listTitle).toHaveFocus()
  })

  test("locking does not move the grams", async () => {
    await openBuilder()
    await add(CHICKEN)
    const { left } = getGrams(CHICKEN).element().getBoundingClientRect()
    await getLock(CHICKEN).click()
    await expect.element(getLock(CHICKEN)).toHaveAttribute("aria-pressed", "true")
    expect(getGrams(CHICKEN).element().getBoundingClientRect().left).toBe(left)
  })

  for (const width of [320, 390, 700, 1024]) {
    test(`a long name fits at ${width}px`, async () => {
      const { innerWidth, innerHeight } = window
      onTestFinished(() => page.viewport(innerWidth, innerHeight))
      await page.viewport(width, 800)
      await openBuilder()
      await add(RICE, LONG)
      await search.fill(LONG.name)
      await expect.element(getInPot(LONG)).toBeVisible()
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width)
      const parts = [getGrams, getLess, getMore, getLock, getRemove].map((get) => get(LONG))
      const boxes = parts.map((part) => part.element().getBoundingClientRect())
      for (const { right } of boxes) expect(right).toBeLessThanOrEqual(width - 24)
    })
  }
})

describe("adding from the search", () => {
  test("clears the search, puts the food first and says so", async () => {
    await openBuilder()
    await add(CHICKEN)
    await search.fill("arroz")
    expectEasyToTouch([getAdd(RICE)])
    await getAdd(RICE).click()
    await expectPot([
      [RICE, 353],
      [CHICKEN, 125],
    ])
    await expect.element(search).toHaveValue("")
    await expect.element(searchTitle).toHaveFocus()
    await expect.element(page.getByText(`${RICE.name} entrou no pote.`)).toBeInTheDocument()
  })

  test("a food that is in the pot goes to its row and changes nothing", async () => {
    await openBuilder()
    await add(CHICKEN, RICE)
    await search.fill("frango")
    await expect.element(getAdd(CHICKEN)).not.toBeInTheDocument()
    await getInPot(CHICKEN).click()
    await expect.element(getRow(CHICKEN)).toHaveFocus()
    await expectPot([
      [RICE, 353],
      [CHICKEN, 125],
    ])
    await expectEnoughContrast()
  })

  test("two foods with the same color stay two foods", async () => {
    const brown = { ...RICE, id: "test:brown", name: "Arroz integral, cozido" }
    await openBuilder({}, [RICE, brown])
    await add(RICE, brown)
    await getRemove(brown).click()
    await expectPot([[RICE, 508]])
  })

  test("a food added from the last of 20 results leaves its row on the screen", async () => {
    const many = Array.from({ length: 20 }, (_, index) => ({
      ...RICE,
      id: `test:${index}`,
      name: `Arroz número ${index + 1}`,
    }))
    await openBuilder({}, many)
    await search.fill("arroz")
    const last = many[19]
    if (!last) throw new Error("There are 20 foods")
    await expect.element(getAdd(last)).toBeInTheDocument()
    window.scrollTo(0, document.documentElement.scrollHeight)
    await getAdd(last).click()
    await expect.element(getGrams(last)).toBeInTheDocument()
    await expect.element(getGrams(last)).toBeInViewport()
  })
})

describe("the saved pot", () => {
  const SAVED: SavedPot = {
    kcal: 800,
    kcalTyped: true,
    proteinPerKcal: 0.075,
    foods: [
      { id: RICE.id, grams: 400.4, locked: false, moved: false, base: 400.4 },
      { id: CHICKEN.id, grams: 180.8, locked: true, moved: false, base: 180.8 },
    ],
  }
  test("a slow one never shows an empty pot", async () => {
    const reading = createSlow<SavedPot | null>()
    await openBuilder({ potDraftStore: { ...createStore(), read: () => reading.promise } })
    await expect.element(listTitle).toBeVisible()
    await expect.element(page.getByText(EMPTY)).not.toBeVisible()
    await expect.element(kcal).not.toBeInTheDocument()
    await search.fill("arroz")
    await expect.element(getAdd(RICE)).toHaveAttribute("aria-disabled", "true")
    await expectEnoughContrast()

    reading.finish(SAVED)
    await expectPot([
      [RICE, 400],
      [CHICKEN, 181],
    ])
    await expect.element(kcal).toHaveValue("800")
    await expect.element(getLock(CHICKEN)).toHaveAttribute("aria-pressed", "true")
    await expect.element(undo).toHaveAttribute("aria-disabled", "true")
  })

  test("opening it saves nothing, and each change does", async () => {
    const saves: SavedPot[] = []
    const store = {
      read: async () => SAVED,
      save: async (pot: SavedPot) => {
        saves.push(pot)
      },
    }
    await openBuilder({ potDraftStore: store })
    await expect.element(getGrams(RICE)).toHaveValue("400")
    expect(saves).toEqual([])
    await getLock(CHICKEN).click()
    await expect.element(getLock(CHICKEN)).toHaveAttribute("aria-pressed", "false")
    expect(saves).toHaveLength(1)
    expect(saves[0]?.foods[1]?.locked).toBe(false)
  })

  for (const [problem, store] of [
    ["that cannot be read", { ...createStore(), read: () => Promise.reject(new Error("damaged")) }],
    [
      "with an unknown food",
      createStore({
        ...SAVED,
        foods: [{ id: "gone", grams: 1, locked: false, moved: false, base: 1 }],
      }),
    ],
  ] as const) {
    test(`one ${problem} shows a notice until the first change`, async () => {
      await openBuilder({ potDraftStore: store })
      await expect.element(page.getByText(UNREADABLE)).toBeVisible()
      await expect.element(page.getByText(EMPTY)).toBeVisible()
      await expectEnoughContrast()
      await add(RICE)
      await expect.element(page.getByText(UNREADABLE)).not.toBeInTheDocument()
    })
  }

  describe("when the person comes back to the page", () => {
    test("a pot that another page saved replaces the old one, and is not overwritten", async () => {
      const store = createStore(SAVED)
      await openBuilder({ potDraftStore: store })
      await getLock(CHICKEN).click()
      await expect.element(undo).toHaveAttribute("aria-disabled", "false")

      const other = { ...SAVED, kcal: 900, foods: SAVED.foods.slice(0, 1) }
      await store.save(other)
      returnToTab()
      await expect.element(kcal).toHaveValue("900")
      await expect.element(getGrams(CHICKEN)).not.toBeInTheDocument()
      await expect.element(undo).toHaveAttribute("aria-disabled", "true")
      expect(await store.read()).toEqual(other)
    })

    test("the new pot waits for the foods, and does not count as unreadable", async () => {
      const store = createStore()
      const foods = createSlow<Food[]>()
      await openBuilder({
        potDraftStore: store,
        foodCatalog: { sources: [], load: () => foods.promise },
      })
      await expect.element(page.getByText(EMPTY)).toBeVisible()
      await store.save(SAVED)
      returnToTab()
      await expect.element(kcal).not.toBeInTheDocument()
      foods.finish(FOODS)
      await expect.element(getGrams(RICE)).toHaveValue("400")
      await expect.element(page.getByText(UNREADABLE)).not.toBeInTheDocument()
    })

    test("its own pot stays, with the history", async () => {
      const store = createStore(SAVED)
      const read = vi.fn(() => store.read())
      await openBuilder({ potDraftStore: { ...store, read } })
      await getLock(CHICKEN).click()
      await expect.element(getLock(CHICKEN)).toHaveAttribute("aria-pressed", "false")
      returnToTab()
      await expect.poll(() => read.mock.calls.length).toBe(2)
      await expect.element(undo).toHaveAttribute("aria-disabled", "false")
      await expect.element(getLock(CHICKEN)).toHaveAttribute("aria-pressed", "false")
    })

    test("a change that could not be saved stays", async () => {
      const read = vi.fn(async () => SAVED)
      await openBuilder({ potDraftStore: { read, save: failToSave } })
      await type(kcal, "900")
      await expect.element(toast).toBeVisible()
      returnToTab()
      await expect.poll(() => read.mock.calls.length).toBe(2)
      await expect.element(kcal).toHaveValue("900")
    })
  })

  test("waits for the foods, and opens when they arrive", async () => {
    const foods = createSlow<Food[]>()
    await openBuilder({
      potDraftStore: createStore(SAVED),
      foodCatalog: { sources: [], load: () => foods.promise },
    })
    await expect.element(listTitle).toBeVisible()
    await expect.element(kcal).not.toBeInTheDocument()
    foods.finish(FOODS)
    await expect.element(getGrams(RICE)).toHaveValue("400")
  })

  test("a save that fails says so once, and again only after one that worked", async () => {
    const disk = { full: true }
    const store = {
      read: async () => null,
      save: async () => {
        if (disk.full) throw new Error("full")
      },
    }
    await openBuilder({ potDraftStore: store })
    const closeToast = toast.getByRole("button", { name: "Fechar" })
    await add(CHICKEN)
    await expect.element(toast).toMatchTextContent("Não deu pra salvar. Tente de novo.")
    await closeToast.click()
    await getLock(CHICKEN).click()
    await expect.element(getLock(CHICKEN)).toHaveAttribute("aria-pressed", "true")
    await expect.element(toast).not.toBeInTheDocument()

    disk.full = false
    await getLock(CHICKEN).click()
    await expect.element(getLock(CHICKEN)).toHaveAttribute("aria-pressed", "false")
    disk.full = true
    await getLock(CHICKEN).click()
    await expect.element(toast).toBeVisible()
  })
})
