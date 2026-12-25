import { describe, expect, onTestFinished, test } from "vitest"
import { page } from "vitest/browser"
import type { Food } from "../../core/domain/food"
import type { LunchboxStore } from "../../core/ports/LunchboxStore"
import type { Ports } from "../ports"
import { createSaved } from "../pot/testBuilder"
import { FOODS, LONG, RICE } from "../pot/testFoods"
import { m } from "../../paraglide/messages.js"
import { overwriteGetLocale } from "../../paraglide/runtime.js"
import { renderWithPorts } from "../renderWithPorts"
import { createSlow, expectEasyToTouch, expectEnoughContrast, expectTapArea } from "../testing"
import { LunchboxesPage } from "./LunchboxesPage"
import { useNewLunchbox } from "./NewLunchbox"
import { createLunchbox, createLunchboxes } from "./testLunchboxes"

const NONE = "Nenhuma marmita salva ainda."
const FAILED = "Não deu pra carregar os alimentos."
const UNREADABLE = "Não deu pra ler suas marmitas salvas. Recarregue a página e tente de novo."

const cards = page.getByRole("article")
const names = page.getByRole("heading", { level: 2 })
const buildLink = page.getByRole("link", { name: "Montar uma marmita", exact: true })
const tryAgain = page.getByRole("button", { name: "Tentar de novo" })

const FIRST = createLunchbox({ id: "first", name: "Frango com arroz" })
const SECOND = createLunchbox({
  id: "second",
  name: "Janta de domingo",
  meal: "dinner",
  pot: createSaved([
    [LONG, 10],
    [RICE, 200],
  ]),
})

const openPage = (lunchboxStore: LunchboxStore, ports: Partial<Ports> = {}) =>
  renderWithPorts(<LunchboxesPage />, {
    foodCatalog: { sources: [], load: async () => FOODS },
    lunchboxStore,
    ...ports,
  })

async function resize(width: number) {
  const { innerWidth, innerHeight } = window
  onTestFinished(() => page.viewport(innerWidth, innerHeight))
  await page.viewport(width, 800)
}

test("nothing saved shows a message and a link to the builder", async () => {
  await openPage(createLunchboxes())
  await expect.element(page.getByText(NONE)).toBeVisible()
  await expect.element(buildLink).toHaveAttribute("href", "/")
  await expect.element(cards).not.toBeInTheDocument()
  expectEasyToTouch([buildLink])
  await expectEnoughContrast()
})

test("each card has the meal, the name and the numbers, in the order of the store", async () => {
  await openPage(createLunchboxes(SECOND, FIRST))
  await expect.element(names.nth(1)).toHaveTextContent(FIRST.name)
  const [second, first] = cards.elements().map((card) => card.textContent)
  expect(first).toContain("Almoço")
  // The rounded grams have 561.
  expect(first).toContain("560 kcal · 471 g")
  expect(first).toContain("proteína 42 g")
  expect(first).toContain("carbo 87 g")
  expect(first).toContain("gordura 3,5 g")
  expect(first).toContain("fibra 15,4 g")
  expect(second).toContain("Janta")
  // Nobody measured the fiber of one of the foods.
  expect(second).toContain("fibra 3,2 g")
  await expect.element(page.getByText("Nova", { exact: true })).not.toBeInTheDocument()
  await expectEnoughContrast()
})

test("a slow list never shows that there is nothing saved", async () => {
  const reading = createSlow<{ lunchboxes: (typeof FIRST)[]; damaged: number }>()
  await openPage({ ...createLunchboxes(), read: () => reading.promise })
  await expect.element(page.getByText(NONE)).not.toBeVisible()
  await expect.element(cards).not.toBeInTheDocument()
  expect(document.querySelectorAll("article")).toHaveLength(3)
  reading.finish({ lunchboxes: [FIRST], damaged: 0 })
  await expect.element(names).toHaveTextContent(FIRST.name)
})

test("a list that cannot be read says so, and never that there is nothing saved", async () => {
  await openPage({ ...createLunchboxes(), read: () => Promise.reject(new Error("broken")) })
  await expect.element(page.getByText(UNREADABLE)).toBeVisible()
  await expect.element(page.getByText(NONE)).not.toBeInTheDocument()
  await expectEnoughContrast()
})

const createDamaged = (damaged: number, ...stored: (typeof FIRST)[]) => ({
  ...createLunchboxes(),
  read: async () => ({ lunchboxes: stored, damaged }),
})

describe("damaged ones do not hide the others", () => {
  const withoutFood = createLunchbox({
    id: "third",
    pot: createSaved([[{ ...RICE, id: "gone" }, 100]]),
  })

  test("one that the store cannot read, and one with a food that does not exist", async () => {
    await openPage(createDamaged(1, SECOND, withoutFood, FIRST))
    await expect
      .element(page.getByText("Não deu pra ler 2 marmitas. Elas continuam guardadas."))
      .toBeVisible()
    await expect.element(cards).toHaveLength(2)
    await expectEnoughContrast()
  })

  test("only one, and nothing else saved", async () => {
    await openPage(createDamaged(1))
    await expect
      .element(page.getByText("Não deu pra ler 1 marmita. Ela continua guardada."))
      .toBeVisible()
    await expect.element(buildLink).toBeVisible()
    await expect.element(page.getByText(NONE)).not.toBeInTheDocument()
  })
})

describe("the foods", () => {
  test("arrive after the names, and nothing moves", async () => {
    const foods = createSlow<Food[]>()
    await openPage(createLunchboxes(FIRST), {
      foodCatalog: { sources: [], load: () => foods.promise },
    })
    await expect.element(names).toHaveTextContent(FIRST.name)
    await expect.element(cards).toMatchTextContent("Almoço")
    const { height } = cards.element().getBoundingClientRect()
    foods.finish(FOODS)
    await expect.element(cards).toMatchTextContent("560 kcal")
    expect(cards.element().getBoundingClientRect().height).toBeCloseTo(height, 0)
  })

  test("that fail leave the names, and can be loaded again", async () => {
    const network = { isDown: true }
    await openPage(createLunchboxes(FIRST), {
      foodCatalog: {
        sources: [],
        load: async () => {
          if (network.isDown) throw new Error("offline")
          return FOODS
        },
      },
    })
    await expect.element(page.getByText(FAILED)).toBeVisible()
    await expect.element(names).toHaveTextContent(FIRST.name)
    await expect.element(cards).toMatchTextContent("– kcal · – g")
    expectTapArea(tryAgain, 44)
    // Beside the text at any width, and never alone below it.
    for (const width of [320, 360, 1440]) {
      await resize(width)
      const text = page.getByText(FAILED).element().getBoundingClientRect()
      const button = tryAgain.element().getBoundingClientRect()
      expect(button.left).toBeGreaterThan(text.right)
      expect(button.top).toBeLessThan(text.bottom)
    }
    await expectEnoughContrast()

    network.isDown = false
    await tryAgain.click()
    await expect.element(cards).toMatchTextContent("560 kcal")
    await expect.element(page.getByText(FAILED)).not.toBeInTheDocument()
    await expect.element(page.getByRole("list")).toHaveFocus()
  })
})

function MarkSecond() {
  const [, setNewId] = useNewLunchbox()
  return (
    <button type="button" onClick={() => setNewId(SECOND.id)}>
      Marcar
    </button>
  )
}

test("only the one that was just saved is new, and it has the focus", async () => {
  await renderWithPorts(
    <>
      <MarkSecond />
      <LunchboxesPage />
    </>,
    {
      foodCatalog: { sources: [], load: async () => FOODS },
      lunchboxStore: createLunchboxes(SECOND, FIRST),
    }
  )
  await expect.element(cards).toHaveLength(2)
  await page.getByRole("button", { name: "Marcar" }).click()
  const isNew = page.getByText("Nova", { exact: true })
  await expect.element(isNew).toBeVisible()
  expect(isNew.element().closest("article")).toBe(cards.nth(0).element())
  await expect.element(page.getByRole("article", { name: SECOND.name })).toHaveFocus()
  await expectEnoughContrast()
})

for (const locale of ["pt-BR", "en"] as const) {
  for (const width of [320, 360]) {
    test(`the longest meal and what marks a new one share a line at ${width}px (${locale})`, async () => {
      onTestFinished(() => overwriteGetLocale(() => "pt-BR"))
      overwriteGetLocale(() => locale)
      // The page has 16px at each side, and here there are 24.
      await resize(width + 16)
      await renderWithPorts(
        <>
          <MarkSecond />
          <LunchboxesPage />
        </>,
        { lunchboxStore: createLunchboxes({ ...SECOND, meal: "any", pot: createSaved([]) }) }
      )
      await page.getByRole("button", { name: "Marcar" }).click()
      const meal = page.getByText(m.lunchbox_both_meals(), { exact: true })
      const isNew = page.getByText(m.lunchbox_new(), { exact: true })
      await expect.element(isNew).toBeVisible()
      const [mealBox, newBox] = [meal, isNew].map((pill) => pill.element().getBoundingClientRect())
      expect(newBox?.top).toBe(mealBox?.top)
      expect(mealBox?.height).toBe(24)
    })
  }
}

const LONG_NAME = "Frango empanado com purê de batata e legumes no vapor da tia"

for (const width of [360, 1024]) {
  test(`a name of more than two lines at ${width}px is cut, and a tap shows it whole`, async () => {
    await resize(width)
    await openPage(createLunchboxes(FIRST, { ...SECOND, name: LONG_NAME }))
    const wholeName = page.getByRole("button", { name: "Ver o nome inteiro" })
    // Only the one that is cut has it.
    await expect.element(wholeName).toHaveAttribute("aria-expanded", "false")
    const name = names.nth(1).element()
    const getLines = () =>
      Math.round(name.clientHeight / Number.parseFloat(getComputedStyle(name).lineHeight))
    expect(getLines()).toBe(2)
    expectTapArea(wholeName, 44)

    await wholeName.click()
    await expect.element(wholeName).toHaveAttribute("aria-expanded", "true")
    expect(getLines()).toBeGreaterThan(2)
    // The letters are a little taller than their line.
    expect(name.scrollHeight - name.clientHeight).toBeLessThan(5)

    await wholeName.click()
    await expect.element(wholeName).toHaveAttribute("aria-expanded", "false")
    expect(getLines()).toBe(2)
    await expect.element(wholeName).toHaveFocus()
  })
}

test("the numbers of a line of cards are at the same height, whatever the names", async () => {
  await resize(1440)
  await openPage(createLunchboxes(FIRST, SECOND, { ...FIRST, id: "third", name: LONG_NAME }))
  await expect.element(cards.nth(2)).toMatchTextContent("560 kcal")
  for (const text of [/^kcal/, /^proteína/]) {
    const tops = page
      .getByText(text)
      .elements()
      .map((element) => Math.round(element.getBoundingClientRect().top))
    expect(tops).toHaveLength(3)
    expect(new Set(tops).size).toBe(1)
  }
})

for (const width of [360, 1024]) {
  test(`the four macros fit in one line at ${width}px`, async () => {
    await resize(width)
    await openPage(createLunchboxes(FIRST))
    await expect.element(cards).toMatchTextContent("560 kcal")
    const tops = ["proteína", "carbo", "gordura", "fibra"].map((macro) =>
      Math.round(cards.getByText(macro, { exact: true }).element().getBoundingClientRect().top)
    )
    expect(new Set(tops).size).toBe(1)
  })
}

for (const [width, columns] of [
  [320, 1],
  [360, 1],
  [390, 1],
  [768, 2],
  [1440, 3],
] as const) {
  test(`${columns} columns at ${width}px, and the longest name stays in its card`, async () => {
    await resize(width)
    const long = { ...SECOND, name: "a".repeat(60) }
    await openPage(createLunchboxes(long, FIRST, { ...FIRST, id: "third" }))
    await expect.element(cards).toHaveLength(3)
    await expect.element(cards.nth(0)).toMatchTextContent("kcal")
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width)
    const boxes = cards.elements().map((card) => card.getBoundingClientRect())
    expect(new Set(boxes.map(({ left }) => Math.round(left))).size).toBe(columns)
    const card = cards.nth(0).element()
    for (const part of card.querySelectorAll("h2, p, span:not(.sr-only)")) {
      expect(part.getBoundingClientRect().right).toBeLessThanOrEqual(
        card.getBoundingClientRect().right - 14
      )
    }
    // On a phone the drawing goes beside the name.
    const drawing = card.firstElementChild?.getBoundingClientRect()
    const name = names.nth(0).element().getBoundingClientRect()
    expect((drawing?.right ?? 0) < name.left).toBe(width < 640)
  })
}
