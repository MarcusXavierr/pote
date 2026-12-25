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
  savedAt: "2026-12-25T13:00:00.000Z",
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

test("each card has the meal, the name and the numbers, the most recent first", async () => {
  await openPage(createLunchboxes(FIRST, SECOND))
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
  await expect.element(cards.getByText("Nova", { exact: true })).not.toBeInTheDocument()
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

describe("the line below the title", () => {
  const intro = page.getByText("Suas marmitas salvas ficam aqui.")
  const start = page.getByRole("button", { name: "Nova marmita" })

  test("says how many are saved, and the button to start another is beside it", async () => {
    for (const width of [320, 360, 390, 1280]) {
      // The page has 16px at each side of a phone, and here there are 24.
      await resize(width < 640 ? width + 16 : width)
      const { unmount } = await openPage(createLunchboxes(FIRST, SECOND))
      const count = page.getByText(/^2 salvas/)
      await expect.element(count).toBeVisible()
      await expect.element(start).toBeEnabled()
      expectEasyToTouch([start])
      const title = page.getByRole("heading", { level: 1 }).element().getBoundingClientRect()
      const button = start.element().getBoundingClientRect()
      expect(button.left).toBeGreaterThan(title.right)
      expect(button.top).toBeLessThan(title.bottom)
      expect(title.height).toBeLessThan(36)
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth)
      const tip = page.getByText(/pra abrir no montador e ajustar os gramas/)
      if (width < 640) await expect.element(tip).not.toBeVisible()
      else await expect.element(tip).toBeVisible()
      await unmount()
    }
  })

  test("one is in the singular, and those that cannot be read do not count", async () => {
    await openPage(createDamaged(3, FIRST))
    await expect.element(page.getByText(/^1 salva($| )/)).toBeVisible()
  })

  test("only introduces the page while there is nothing to count", async () => {
    await openPage(createLunchboxes())
    await expect.element(page.getByText(NONE)).toBeVisible()
    await expect.element(intro).toBeVisible()
    await expect.element(start).not.toBeInTheDocument()
    await expect.element(page.getByRole("searchbox")).not.toBeInTheDocument()
  })

  for (const width of [320, 360, 1280]) {
    test(`moves nothing when the list arrives at ${width}px`, async () => {
      // The page has 16px at each side of a phone, and here there are 24.
      await resize(width === 1280 ? width : width + 16)
      const reading = createSlow<{ lunchboxes: (typeof FIRST)[]; damaged: number }>()
      await openPage({ ...createLunchboxes(), read: () => reading.promise })
      await expect.element(intro).toBeVisible()
      const first = document.querySelector("article")?.getBoundingClientRect()
      reading.finish({ lunchboxes: [FIRST], damaged: 0 })
      await expect.element(cards).toMatchTextContent("560 kcal")
      const card = cards.element().getBoundingClientRect()
      expect(card.top).toBeCloseTo(first?.top ?? 0, 0)
      // Narrower than that, the macros take one line or two, and only the numbers say it.
      if (width > 320) expect(card.height).toBeCloseTo(first?.height ?? 0, 0)
    })
  }
})

const getFilter = (meal: string) => page.getByRole("radio", { name: meal, exact: true })

const choose = (meal: string) =>
  page.getByRole("group", { name: "Filtrar por refeição" }).getByText(meal, { exact: true }).click()

const expectNames = (...expected: string[]) =>
  expect.poll(() => names.elements().map((name) => name.textContent)).toEqual(expected)

/** The middle of the capital letters, which is not the middle of their line. */
function getLettersMiddle(element: Element) {
  const text = document.createRange()
  text.selectNodeContents(element)
  const context = document.createElement("canvas").getContext("2d")
  if (!context) throw new Error("no canvas")
  const { fontWeight, fontSize, fontFamily } = getComputedStyle(element)
  context.font = `${fontWeight} ${fontSize} ${fontFamily}`
  const { fontBoundingBoxAscent, actualBoundingBoxAscent } = context.measureText("M")
  return text.getBoundingClientRect().top + fontBoundingBoxAscent - actualBoundingBoxAscent / 2
}

describe("the line of the title", () => {
  for (const width of [320, 360, 390, 1440]) {
    test(`has the button in the middle of the title, and moves nothing, at ${width}px`, async () => {
      const { innerWidth, innerHeight } = window
      onTestFinished(() => page.viewport(innerWidth, innerHeight))
      // The page has 16px at each side, and here there are 24.
      await page.viewport(width + 16, 800)
      const title = page.getByRole("heading", { level: 1 })
      const start = page.getByRole("button", { name: "Nova marmita" })
      const getGap = (text: string | RegExp) =>
        page.getByText(text).element().getBoundingClientRect().top -
        title.element().getBoundingClientRect().bottom

      const empty = await openPage(createLunchboxes())
      await expect.element(page.getByText(NONE)).toBeVisible()
      const gap = getGap("Suas marmitas salvas ficam aqui.")
      await empty.unmount()

      await openPage(createLunchboxes(FIRST))
      await expect.element(start).toBeVisible()
      const box = start.element().getBoundingClientRect()
      const middle = box.top + box.height / 2
      expect(Math.abs(middle - getLettersMiddle(title.element()))).toBeLessThan(1)
      expect(box.right).toBeCloseTo(window.innerWidth - 24, 0)
      expect(getGap(/^1 salva/)).toBeCloseTo(gap, 1)
    })
  }
})

describe("searching", () => {
  const search = page.getByRole("searchbox", { name: "Buscar marmita" })
  const ANY = createLunchbox({
    id: "any",
    name: "Omelete",
    meal: "any",
    savedAt: "2026-12-01T12:00:00.000Z",
  })

  test("finds by the name and by the meal, together", async () => {
    await openPage(createLunchboxes(FIRST, SECOND, ANY))
    await expectNames(SECOND.name, FIRST.name, ANY.name)
    await expect.element(getFilter("Todas")).toBeChecked()

    await search.fill("ARROZ frango")
    await expectNames(FIRST.name)
    // How many are saved, and not how many it found.
    await expect.element(page.getByText(/^3 salvas/)).toBeVisible()
    await search.fill("")
    await choose("Almoço")
    await expectNames(FIRST.name, ANY.name)
    await choose("Janta")
    await expectNames(SECOND.name, ANY.name)
    await search.fill("omel")
    await expectNames(ANY.name)
    await choose("Todas")
    await expectNames(ANY.name)
    await expectEnoughContrast()
  })

  test("without results says why, and the person can go on typing", async () => {
    await openPage(createLunchboxes(FIRST))
    await choose("Janta")
    const noMeal = page.getByText("Nenhuma marmita pra essa refeição.")
    const noName = page.getByText("Nenhuma marmita com esse nome.")
    await expect.element(noMeal).toBeVisible()
    await search.fill("peixe")
    await expect.element(noName).toBeVisible()
    await expect.element(noMeal).not.toBeInTheDocument()
    await expect.element(search).toHaveFocus()
    await expectEnoughContrast()
    // The name exists, in the other meal.
    await search.fill("frango")
    await expect.element(noMeal).toBeVisible()
    await expect.element(noName).not.toBeInTheDocument()
    await choose("Todas")
    await expectNames(FIRST.name)
    await expect.element(noMeal).not.toBeInTheDocument()
  })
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
  const isNew = cards.getByText("Nova", { exact: true })
  await expect.element(isNew).toBeVisible()
  expect(isNew.element().closest("article")).toBe(cards.nth(0).element())
  await expect.element(page.getByRole("article", { name: SECOND.name })).toHaveFocus()
  await expectEnoughContrast()
  // Only once: the search must keep the focus.
  const search = page.getByRole("searchbox")
  await search.fill("janta")
  await expect.element(cards).toHaveLength(1)
  await expect.element(search).toHaveFocus()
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
      const isNew = cards.getByText(m.lunchbox_new(), { exact: true })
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
    await openPage(createLunchboxes(FIRST, { ...FIRST, id: "long", name: LONG_NAME }))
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
