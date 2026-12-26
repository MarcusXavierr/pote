import { describe, expect, onTestFinished, test } from "vitest"
import { page } from "vitest/browser"
import { DEFAULT_GOALS, type Goals, type MealSplit } from "../../core/domain/goals"
import { m } from "../../paraglide/messages.js"
import { overwriteGetLocale } from "../../paraglide/runtime.js"
import {
  afterPaint,
  createSlow,
  expectEnoughContrast,
  expectTapArea,
  holdMotion,
  preferReducedMotion,
  press,
  returnToTab,
  watchFrames,
} from "../testing"
import {
  add,
  createSaved,
  createStore,
  getAdd,
  getGrams,
  getLock,
  getRemove,
  kcal,
  list,
  openBuilder,
  search,
  type,
  undo,
  withGoals,
} from "./testBuilder"
import { BEANS, BROCCOLI, CHICKEN, GROUND_BEEF, LONG, OIL, RICE } from "./testFoods"

const legend = page.getByText(/^A marquinha é a média sugerida/)
/** Only without saved goals. */
const notice = page.getByText(/^Usando a meta padrão de/)
const link = page.getByRole("link", { name: "Mudar metas", exact: true })
const question = page.getByText("Usou óleo ou azeite no preparo?")
const suggested = page.getByText(/^recomendado pelas suas metas:/)

const card = page.getByRole("region", { name: "Calorias do pote", exact: true })
/** What people see is "Pôr 10 g". */
const addOil = page.getByRole("button", { name: "Pôr 10 g de azeite", exact: true })
const oilAdded = card.getByText("Azeite de oliva extra virgem entrou no pote.")

const getAmounts = () =>
  page
    .getByRole("definition")
    .elements()
    .map((amount) => amount.textContent)

/** What the person reads and, after it, what a screen reader says in its place. */
const compared = (amount: string, goal: string) => `${amount} g de ~${goal} g de cerca de ${goal} g`

type Bar = "protein" | "carbs" | "fat" | "fiber"

/** The parts of a bar on the screen: what is filled, and where the marker is, both from 0 to 1. */
function measureBar(name: Bar) {
  const bar = document.querySelector(`[data-bar="${name}"]`)
  const fill = bar?.querySelector("[data-fill]")
  const marker = bar?.querySelector("[data-marker]")
  if (!bar || !fill || !marker) throw new Error(`${name} has no bar`)
  const box = bar.getBoundingClientRect()
  const { backgroundColor, clipPath } = getComputedStyle(fill)
  // The fill is as wide as the bar, and its right side is cut: "inset(0px 29% 0px 0px round 99px)".
  if (clipPath === "none") throw new Error(`${name} is not cut`)
  const [cut] = /(?<=^inset\(0px )[\d.]+(?=%)/.exec(clipPath) ?? ["0"]
  const { left, width } = marker.getBoundingClientRect()
  return {
    filled: 1 - Number(cut) / 100,
    marker: (left + width / 2 - box.left) / box.width,
    left: box.left,
    right: box.right,
    color: backgroundColor,
  }
}

const settle = () =>
  Promise.allSettled(document.getAnimations().map((animation) => animation.finished))

const withMeals = (split: MealSplit): Goals => ({ ...DEFAULT_GOALS, split })
const TWO_MEALS = withMeals({ kind: "typed", lunch: 700, dinner: 500 })

const THREE = createSaved([
  [BEANS, 158],
  [RICE, 282],
  [CHICKEN, 107],
])

test("the bars show the pot next to the goals", async () => {
  await openBuilder(withGoals(DEFAULT_GOALS))
  await add(CHICKEN, RICE, BEANS)
  await expect
    .poll(getAmounts)
    .toEqual([
      compared("49", "49"),
      compared("101", "73"),
      compared("4", "18"),
      compared("17,9", "9"),
    ])
  await settle()
  for (const name of ["protein", "carbs", "fat", "fiber"] as const) {
    expect(measureBar(name).marker).toBeCloseTo(2 / 3, 1)
  }
  expect(measureBar("fat").filled).toBeCloseTo(0.15, 2)
  expect(measureBar("carbs").filled).toBeCloseTo(0.92, 2)
  expect(measureBar("fiber").filled).toBeCloseTo(1, 2)
  await expect.element(legend).toBeVisible()
  await expect.element(notice).not.toBeInTheDocument()
  await expect.element(link).not.toBeInTheDocument()
  await expectEnoughContrast()
})

test("a bar far over the suggestion is full, in its normal color", async () => {
  await openBuilder(withGoals(DEFAULT_GOALS))
  await expect.element(kcal).toBeVisible()
  const { color } = measureBar("protein")
  // 131 g for a suggestion of 49.
  await add(CHICKEN)
  await settle()
  expect(measureBar("protein").filled).toBeCloseTo(1, 2)
  expect(measureBar("protein").color).toBe(color)
})

test("the least a bar shows is a circle, and nothing when there is nothing", async () => {
  await openBuilder(withGoals(DEFAULT_GOALS))
  await expect.element(legend).toBeVisible()
  const circle = document.querySelector('[data-bar="fat"] [data-start]')
  if (!circle) throw new Error("the bar has no circle")
  expect(getComputedStyle(circle).opacity).toBe("0")
  // 1 g of fat for a suggestion of 18, which is thinner than the circle.
  await add(RICE)
  await settle()
  expect(getComputedStyle(circle).opacity).toBe("1")
  const { width, height } = circle.getBoundingClientRect()
  expect(width).toBeCloseTo(height, 0)
  const { filled, left, right } = measureBar("fat")
  expect(filled * (right - left)).toBeLessThan(width)
})

test("with other goals per meal, the line has both, and the markers follow the pot", async () => {
  await openBuilder(withGoals(TWO_MEALS))
  await add(CHICKEN, RICE, BEANS)
  const line = page.getByText(/^nas suas metas:/)
  await expect.element(line).toHaveTextContent("nas suas metas: almoço 700 kcal, janta 500 kcal")
  const protein = page.getByRole("definition").first()
  await expect.element(protein).toMatchTextContent("de ~53 g")
  await type(kcal, "500")
  await expect.element(protein).toMatchTextContent("de ~38 g")
  await expect.element(line).toBeVisible()
})

for (const width of [undefined, 1024, 360, 320]) {
  test(`the calories of the goals come and go, and nothing moves (${width ?? "normal"})`, async () => {
    if (width) await resize(width)
    await openBuilder({ ...withGoals(DEFAULT_GOALS), potDraftStore: createStore(THREE) })
    await expect.element(legend).toBeVisible()
    await expect.element(suggested).not.toBeInTheDocument()
    await settle()
    const getTop = () => Math.round(legend.element().getBoundingClientRect().top)
    const top = getTop()
    await type(kcal, "800")
    await expect.element(suggested).toHaveTextContent("recomendado pelas suas metas: 650 kcal")
    expect(getTop()).toBe(top)
    await expectEnoughContrast()
    await type(kcal, "650")
    await expect.element(suggested).not.toBeInTheDocument()
    expect(getTop()).toBe(top)
  })
}

/** Rice alone, next to the default goals. */
const RICE_AMOUNTS = [
  compared("13", "49"),
  compared("143", "73"),
  compared("1", "18"),
  compared("8,1", "9"),
]

describe("without saved goals the pot is next to the default ones, and the card says so", () => {
  for (const [name, read] of [
    ["none saved", async () => null],
    ["unreadable", () => Promise.reject(new Error("damaged"))],
  ] as const) {
    test(name, async () => {
      await openBuilder({ goalsStore: { read, save: async () => {} } })
      await add(RICE)
      await expect.poll(getAmounts).toEqual(RICE_AMOUNTS)
      expect(document.querySelectorAll("[data-bar]")).toHaveLength(4)
      await expect.element(legend).toBeVisible()
      await expect.element(question).toBeVisible()
      await expect
        .element(notice)
        .toHaveTextContent("Usando a meta padrão de 2100 kcal por dia. Mudar metas")
      await expect.element(link).toHaveAttribute("href", "/metas")
      await expectEnoughContrast()

      // Where saved goals show their own calories.
      await type(kcal, "800")
      await expect.element(page.getByRole("definition").first()).toMatchTextContent("de ~60 g")
      await expect.element(notice).toBeVisible()
      await expect.element(card).not.toMatchTextContent(/suas metas/)
    })
  }
})

test("saved goals without a meal have the bars, and no calories to recommend", async () => {
  await openBuilder(withGoals(withMeals({ kind: "typed", lunch: 0, dinner: 0 })))
  await add(RICE)
  await expect.poll(getAmounts).toEqual(RICE_AMOUNTS)
  expect(document.querySelectorAll("[data-bar]")).toHaveLength(4)
  await expect.element(legend).toBeVisible()
  await type(kcal, "800")
  await expect.element(page.getByRole("definition").first()).toMatchTextContent("de ~60 g")
  await expect.element(card).not.toMatchTextContent(/suas metas/)
  await expect.element(notice).not.toBeInTheDocument()
  await expectEnoughContrast()
})

describe("while the goals are read, nothing says that they are the default ones", () => {
  for (const [name, saved] of [
    ["none saved", null],
    ["saved", DEFAULT_GOALS],
  ] as const) {
    test(name, async () => {
      const reading = createSlow<Goals | null>()
      await openBuilder({ goalsStore: { read: () => reading.promise, save: async () => {} } })
      await expect.element(card).toBeVisible()
      let wasSeen = notice.elements().length > 0
      const observer = new MutationObserver(() => {
        wasSeen ||= notice.elements().length > 0
      })
      observer.observe(document.body, { childList: true, subtree: true, characterData: true })
      onTestFinished(() => observer.disconnect())
      await afterPaint()
      expect(wasSeen).toBe(false)

      reading.finish(saved)
      await expect.element(kcal).toBeVisible()
      if (saved) expect(wasSeen).toBe(false)
      else await expect.element(notice).toBeVisible()
    })
  }
})

test("goals saved in another tab take the notice away when the person comes back", async () => {
  let saved: Goals | null = null
  await openBuilder({
    goalsStore: { read: async () => saved, save: async () => {} },
    potDraftStore: createStore(THREE),
  })
  await expect.element(notice).toBeVisible()
  saved = TWO_MEALS
  returnToTab()
  await expect.element(page.getByText(/^nas suas metas:/)).toBeVisible()
  await expect.element(notice).not.toBeInTheDocument()
  await expect.element(getGrams(RICE)).toHaveValue("282")
})

/** One box for each line that a part of the text takes. */
function getLines(node: Node, start: number, end: number) {
  const range = document.createRange()
  range.setStart(node, start)
  range.setEnd(node, end)
  return [...range.getClientRects()]
}

describe("the notice keeps the number with its unit, and the link beside its last words", () => {
  for (const locale of ["pt-BR", "en"] as const) {
    for (const [width, calories] of [
      [320, "650"],
      [360, "650"],
      [390, "650"],
      [1024, "650"],
      [1024, "9999"],
      [1440, "650"],
    ] as const) {
      test(`${locale} at ${width}px with ${calories} kcal`, async () => {
        onTestFinished(() => overwriteGetLocale(() => "pt-BR"))
        overwriteGetLocale(() => locale)
        // Below `lg` the page has 16px at each side, and here there are 24.
        const viewport = width < 1024 ? width + 16 : width
        await resize(viewport)
        await openBuilder({
          potDraftStore: createStore({ ...createSaved([[RICE, 508]]), kcal: Number(calories) }),
        })
        const change = page.getByRole("link", { name: m.pot_change_goals(), exact: true })
        await expect.element(change).toBeVisible()
        await settle()

        const text = change.element().parentElement?.firstChild
        const words = text?.textContent ?? ""
        const start = words.indexOf("2100")
        if (!text || start < 0) throw new Error("the notice has no calories")
        const measure = () => {
          const [linkBox, ...others] =
            change.element().querySelector("span")?.getClientRects() ?? []
          const end = getLines(text, 0, words.trimEnd().length).at(-1)
          return {
            linesOfTheNumber: getLines(text, start, start + "2100 kcal".length).length,
            linesOfTheLink: 1 + others.length,
            isBesideTheText:
              linkBox && end && Math.abs(linkBox.top - end.top) < 2 && linkBox.left >= end.right,
          }
        }
        await expect
          .poll(measure)
          .toEqual({ linesOfTheNumber: 1, linesOfTheLink: 1, isBesideTheText: true })
        expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(viewport)
        if (width === 1024) {
          const region = page.getByRole("region", { name: m.pot_kcal(), exact: true })
          await expect.poll(() => region.element().clientHeight).toBe(616)
        }
        expectTapArea(change, 44)
        await expectEnoughContrast()
      })
    }
  }
})

describe("the movement of a bar", () => {
  test("goes from the old value to the new one", async () => {
    await openBuilder({ ...withGoals(DEFAULT_GOALS), potDraftStore: createStore(THREE) })
    await expect.element(legend).toBeVisible()
    const fill = document.querySelector('[data-bar="fat"] [data-fill]')
    const from = measureBar("fat").filled
    // A loaded pot appears still.
    expect(fill?.getAnimations()).toEqual([])

    await search.fill(LONG.name)
    await expect.element(getAdd(LONG)).toBeVisible()
    press(getAdd(LONG))
    // Without the waiting of a real click, or a slow computer would only see the end.
    await expect.poll(() => fill?.getAnimations()).toHaveLength(1)
    const [transition] = fill?.getAnimations() ?? []
    if (!transition) throw new Error("the bar does not move")
    transition.pause()
    transition.currentTime = 0
    expect(measureBar("fat").filled).toBeCloseTo(from, 2)
    transition.currentTime = 60
    const middle = measureBar("fat").filled
    transition.finish()
    expect(middle).toBeGreaterThan(from + 0.02)
    expect(measureBar("fat").filled).toBeGreaterThan(middle + 0.02)
  })

  test("does not exist for who prefers less motion", async () => {
    await preferReducedMotion()
    await openBuilder({ ...withGoals(DEFAULT_GOALS), potDraftStore: createStore(THREE) })
    await expect.element(legend).toBeVisible()
    const from = measureBar("fat").filled
    await search.fill(LONG.name)
    await expect.element(getAdd(LONG)).toBeVisible()
    press(getAdd(LONG))
    // Right after the change, when a transition would still be running.
    await expect.poll(() => measureBar("fat").filled).not.toBe(from)
    expect(document.querySelector('[data-bar="fat"] [data-fill]')?.getAnimations()).toEqual([])
  })
})

/** What opens and closes. */
const getTip = () => {
  const tip = document.querySelector<HTMLElement>("[data-oil-tip]")
  if (!tip) throw new Error("the tip is not on the page")
  return tip
}
/** Puts the opening or the closing at this moment, and holds it there. */
const holdTip = (ms: number) => {
  const running = getTip().getAnimations()
  for (const animation of running) {
    animation.pause()
    animation.currentTime = ms
  }
  return running.length
}
const getMiddle = ({ top, height }: DOMRect) => top + height / 2

const openWithRice = () =>
  openBuilder({
    ...withGoals(DEFAULT_GOALS),
    potDraftStore: createStore(createSaved([[RICE, 508]])),
  })

describe("the question about the oil", () => {
  test("comes with the first food, and goes when the oil enters", async () => {
    await openBuilder(withGoals(DEFAULT_GOALS))
    await expect.element(legend).toBeVisible()
    await expect.element(question).not.toBeInTheDocument()

    await add(RICE)
    await expect.element(getGrams(RICE)).toHaveValue("508")
    await expect.element(question).toBeVisible()
    await expect.element(addOil).toHaveTextContent("Pôr 10 g")
    await settle()
    expectTapArea(addOil, 44)
    await expectEnoughContrast()

    await addOil.click()
    await expect.element(getGrams(OIL)).toHaveValue("10")
    await expect.element(kcal).toHaveValue("650")
    await expect.element(question).not.toBeVisible()
    await expect.element(addOil).not.toBeInTheDocument()
    await expect.element(card).toHaveFocus()
    await expect.element(oilAdded).toBeInTheDocument()
    await expectEnoughContrast()

    await undo.click()
    await expect.element(getGrams(OIL)).not.toBeInTheDocument()
    await expect.element(getGrams(RICE)).toHaveValue("508")
    await expect.element(question).toBeVisible()
    // Empty, so that adding it again is announced again.
    await expect.element(oilAdded).not.toBeInTheDocument()
  })

  test("without saved goals, adding the oil and undoing it say the same", async () => {
    await openBuilder({ potDraftStore: createStore(createSaved([[RICE, 508]])) })
    await addOil.click()
    await expect.element(getGrams(OIL)).toHaveValue("10")
    await expect.element(question).not.toBeVisible()
    await expect.element(card).toHaveFocus()
    await expect.element(oilAdded).toBeInTheDocument()
    await undo.click()
    await expect.element(getGrams(RICE)).toHaveValue("508")
    await expect.element(question).toBeVisible()
    await expect.element(oilAdded).not.toBeInTheDocument()
  })

  test("asks, and does not interrupt or warn", async () => {
    await openWithRice()
    await expect.element(question).toBeVisible()
    await expect.element(page.getByRole("alert")).not.toBeInTheDocument()
    expect(question.element().closest("output, [aria-live], [role=status]")).toBeNull()
  })

  test("never comes with ground beef in the pot", async () => {
    await openBuilder(withGoals(DEFAULT_GOALS))
    await add(GROUND_BEEF, RICE, BEANS, BROCCOLI)
    await expect.element(page.getByRole("definition").nth(2)).toMatchTextContent("16,4 g de ~18 g")
    await expect.element(question).not.toBeInTheDocument()
  })

  test("goes when every food is locked", async () => {
    await openWithRice()
    await expect.element(question).toBeVisible()
    await getLock(RICE).click()
    await expect.element(question).not.toBeVisible()
  })

  test("an old announcement does not come back", async () => {
    await openWithRice()
    await addOil.click()
    await expect.element(oilAdded).toBeInTheDocument()
    await getRemove(OIL).click()
    await expect.element(question).toBeVisible()
    await add(LONG)
    await expect.element(question).not.toBeVisible()
    await expect.element(oilAdded).not.toBeInTheDocument()
  })

  test("two fast taps add the oil once", async () => {
    await openWithRice()
    await expect.element(addOil).toBeVisible()
    const button = addOil.element()
    press(addOil)
    if (button instanceof HTMLElement) button.click()
    await expect.element(getGrams(OIL)).toHaveValue("10")
    await expect.element(list.getByRole("listitem")).toHaveLength(2)
    await undo.click()
    await expect.element(getGrams(OIL)).not.toBeInTheDocument()
    await expect.element(undo).toHaveAttribute("aria-disabled", "true")
  })

  test("undoing while it closes opens it again from there", async () => {
    await openWithRice()
    await expect.element(addOil).toBeVisible()
    await settle()
    const { height } = getTip().getBoundingClientRect()
    press(addOil)
    await expect.poll(() => holdTip(80)).not.toBe(0)
    const middle = getTip().getBoundingClientRect().height
    expect(middle).toBeGreaterThan(1)
    expect(middle).toBeLessThan(height - 1)
    expect(getTip().inert).toBe(true)

    press(undo)
    await expect.poll(() => getTip().inert).toBe(false)
    holdTip(0)
    expect(getTip().getBoundingClientRect().height).toBeCloseTo(middle, 0)
    for (const animation of getTip().getAnimations()) animation.finish()
    expect(getTip().getBoundingClientRect().height).toBeCloseTo(height, 0)
    await addOil.click()
    await expect.element(getGrams(OIL)).toHaveValue("10")
  })

  test("on a phone, opens without moving what the person just used", async () => {
    await resize(390)
    await openBuilder(withGoals(DEFAULT_GOALS))
    await expect.element(legend).toBeVisible()
    const title = page.getByRole("heading", { name: "Adicionar ao pote" })
    const getTop = (part: typeof title) => Math.round(part.element().getBoundingClientRect().top)
    // The end of the card is on the screen, above the search.
    window.scrollBy(0, getTop(title) - 300)
    await search.fill("arroz")
    const titleTop = getTop(title)
    press(getAdd(RICE))
    await expect.element(addOil).toBeVisible()
    await settle()
    await afterPaint()
    expect(getTop(title)).toBe(titleTop)

    await addOil.click()
    await expect.element(addOil).not.toBeInTheDocument()
    await settle()
    await afterPaint()
    const undoTop = getTop(undo)
    await undo.click()
    await expect.element(addOil).toBeVisible()
    await settle()
    await afterPaint()
    expect(getTop(undo)).toBe(undoTop)
  })

  test("appears at once for who prefers less motion", async () => {
    await preferReducedMotion()
    await openBuilder(withGoals(DEFAULT_GOALS))
    await search.fill(RICE.name)
    await expect.element(getAdd(RICE)).toBeVisible()
    press(getAdd(RICE))
    await expect.poll(() => getTip().inert).toBe(false)
    expect(getTip().getAnimations()).toEqual([])
    await expect.element(addOil).toBeVisible()
  })
})

for (const width of [1440, 1024]) {
  test(`the drawing keeps its size while the question comes and goes (${width})`, async () => {
    await resize(width)
    await openBuilder({
      ...withGoals(DEFAULT_GOALS),
      potDraftStore: createStore(
        createSaved([
          [GROUND_BEEF, 160],
          [RICE, 243],
        ])
      ),
    })
    await expect.element(legend).toBeVisible()
    await expect.element(question).not.toBeInTheDocument()
    holdMotion()
    const panel = page.getByRole("region", { name: "Seu pote de hoje" })
    const measure = () => {
      const [drawing, beside] = [panel, card].map((part) => part.element().getBoundingClientRect())
      return [drawing?.height, drawing?.bottom, beside?.bottom].map((side) => Math.round(side ?? 0))
    }
    const [height, bottom, cardBottom] = measure()
    expect(cardBottom).toBe(bottom)

    press(getRemove(GROUND_BEEF))
    const opening = await watchFrames(measure)
    await expect.element(addOil).toBeVisible()
    press(addOil)
    const closing = await watchFrames(measure)
    for (const frame of [...opening, ...closing]) expect(frame).toEqual([height, bottom, bottom])
  })
}

/** Of each nutrient: a box on a phone, and a row on a computer. */
const getBoxes = () =>
  page
    .getByRole("term")
    .elements()
    .map((name) => (name.parentElement ?? name).getBoundingClientRect())

/** From the top of the card, so that nothing above it counts. */
const getRowTops = () => {
  const { top } = card.element().getBoundingClientRect()
  return getBoxes().map((row) => Math.round(row.top - top))
}

describe("on a computer the rows use the height of the card, with and without the question", () => {
  for (const width of [1440, 1024]) {
    for (const [name, ports] of [
      ["default goals", {}],
      ["saved goals", withGoals(DEFAULT_GOALS)],
    ] as const) {
      test(`${name} at ${width}px`, async () => {
        await resize(width)
        await openBuilder(ports)
        await expect.element(legend).toBeVisible()
        const save = page.getByRole("button", { name: "Salvar marmita" })
        const getTop = (part: typeof save) => part.element().getBoundingClientRect().top
        const getFree = (above: Element) =>
          Math.round(getTop(save) - above.getBoundingClientRect().bottom)
        await expect.poll(() => getFree(legend.element())).toBe(60)
        const closed = getRowTops()

        await add(RICE)
        await expect.element(question).toBeVisible()
        await settle()
        await expect.poll(() => getFree(getTip())).toBe(20)
        // The first row stays, and the last one moves half of what the question takes.
        const getMoves = () => getRowTops().map((top, row) => (closed[row] ?? 0) - top)
        await expect.poll(() => getMoves()[0]).toBe(0)
        await expect.poll(() => getMoves()[3]).toBe(40)
      })
    }
  }
})

for (const width of [1440, 360]) {
  test(`the rows do not jump when the pot is read, even with the question (${width})`, async () => {
    // The page has 16px at each side on a phone, and here there are 24.
    await resize(width === 360 ? width + 16 : width)
    const reading = createSlow<Goals | null>()
    await openBuilder({
      goalsStore: { read: () => reading.promise, save: async () => {} },
      potDraftStore: createStore(createSaved([[RICE, 508]])),
    })
    await expect.element(legend).toBeInTheDocument()
    const before = getRowTops()
    // As soon as it is on the page, or a slow computer would only see the end.
    const held = new Promise<number>((resolve) => {
      const observer = new MutationObserver(() => {
        if (!document.querySelector("[data-oil-tip]")) return
        observer.disconnect()
        resolve(holdTip(0))
      })
      observer.observe(document.body, { childList: true, subtree: true })
    })
    reading.finish(DEFAULT_GOALS)
    // On a phone it opens below the rows, and is there at once.
    if (width === 1440) expect(await held).not.toBe(0)
    else expect(await held).toBe(0)
    expect(getRowTops()).toEqual(before)
  })
}

test("a pot from another tab, also with the question, appears still", async () => {
  await resize(1440)
  const potDraftStore = createStore(createSaved([[RICE, 508]]))
  await openBuilder({ ...withGoals(DEFAULT_GOALS), potDraftStore })
  await expect.element(question).toBeVisible()
  await settle()
  const before = getRowTops()
  const old = getTip()
  await potDraftStore.save({ ...createSaved([[RICE, 547]]), kcal: 700 })
  // As soon as it is on the page, or a slow computer would only see the end.
  const arrived = new Promise<{ moving: number; rows: number[] }>((resolve) => {
    const observer = new MutationObserver(() => {
      if (old.isConnected) return
      observer.disconnect()
      resolve({ moving: holdTip(0), rows: getRowTops() })
    })
    observer.observe(document.body, { childList: true, subtree: true })
  })
  returnToTab()
  expect(await arrived).toEqual({ moving: 0, rows: before })
  await expect.element(kcal).toHaveValue("700")
})

describe("below a computer the nutrients are four equal boxes, also while the pot is read", () => {
  for (const [width, columns] of [
    [320, 2],
    [360, 2],
    [390, 2],
    [480, 4],
    [768, 4],
  ] as const) {
    test(`${columns} in each row at ${width}px`, async () => {
      // The page has 16px at each side, and here there are 24.
      await resize(width + 16)
      const reading = createSlow<Goals | null>()
      await openBuilder({
        goalsStore: { read: () => reading.promise, save: async () => {} },
        potDraftStore: createStore({
          ...createSaved([
            [CHICKEN, 400],
            [RICE, 440],
            [BEANS, 158],
          ]),
          kcal: 1300,
        }),
      })
      const getSizes = () =>
        getBoxes().map((box) => `${Math.round(box.width)} x ${Math.round(box.height)}`)
      await expect.element(legend).toBeInTheDocument()
      const sizes = getSizes()

      reading.finish(DEFAULT_GOALS)
      await expect.element(kcal).toBeVisible()
      await expect.poll(getSizes).toEqual(sizes)
      expect(new Set(sizes).size).toBe(1)
      expect(new Set(getBoxes().map(({ top }) => Math.round(top))).size).toBe(4 / columns)
      expect(new Set(getBoxes().map(({ left }) => Math.round(left))).size).toBe(columns)
      for (const [index, amount] of page.getByRole("definition").elements().entries()) {
        for (const text of amount.querySelectorAll("span:not(.sr-only)")) {
          const { right } = getBoxes()[index] ?? new DOMRect()
          const words = document.createRange()
          words.selectNodeContents(text)
          expect(words.getBoundingClientRect().right).toBeLessThanOrEqual(right - 12)
        }
      }
      await expectEnoughContrast()
    })
  }
})

for (const width of [360, 390]) {
  test(`the legend fills two lines of the card at ${width}px`, async () => {
    // The page has 16px at each side, and here there are 24.
    await resize(width + 16)
    await openWithRice()
    await expect.element(legend).toBeVisible()
    const text = document.createRange()
    text.selectNodeContents(legend.element())
    const lines = [...text.getClientRects()].map((line) => line.width)
    expect(lines).toHaveLength(2)
    expect(Math.max(...lines)).toBeGreaterThan(legend.element().clientWidth * 0.8)
  })
}

test("in English, the fullest card is still as tall as the drawing", async () => {
  onTestFinished(() => overwriteGetLocale(() => "pt-BR"))
  overwriteGetLocale(() => "en")
  await resize(1024)
  await openBuilder({
    ...withGoals(withMeals({ kind: "typed", lunch: 1050, dinner: 1000 })),
    potDraftStore: createStore(createSaved([[RICE, 508]])),
  })
  await expect
    .element(page.getByRole("button", { name: m.pot_oil_add_spoken({ grams: "10" }) }))
    .toBeVisible()
  await settle()
  const [drawing, beside] = [m.builder_title(), m.pot_kcal()].map((name) =>
    page.getByRole("region", { name, exact: true }).element()
  )
  expect(drawing?.clientHeight).toBe(616)
  expect(beside?.clientHeight).toBe(616)
})

describe("the question and its button are on one row, in a box with no empty strip", () => {
  for (const locale of ["pt-BR", "en"] as const) {
    for (const width of [320, 360, 390, 1440]) {
      test(`${locale} at ${width}px`, async () => {
        onTestFinished(() => overwriteGetLocale(() => "pt-BR"))
        overwriteGetLocale(() => locale)
        // The page has 16px at each side, and here there are 24.
        await resize(width + 16)
        await openWithRice()
        const text = page.getByText(m.pot_oil_question())
        const button = page.getByRole("button", { name: m.pot_oil_add_spoken({ grams: "10" }) })
        await expect.element(button).toBeVisible()
        await settle()
        const box = text.element().closest("div")?.getBoundingClientRect()
        const [textBox, buttonBox, save] = [
          text,
          button,
          page.getByRole("button", { name: m.lunchbox_save() }),
        ].map((part) => part.element().getBoundingClientRect())
        if (!box || !textBox || !buttonBox || !save) throw new Error("a part has no box")
        expect(buttonBox.left).toBeGreaterThan(textBox.right)
        expect(Math.abs(getMiddle(buttonBox) - getMiddle(textBox))).toBeLessThan(1.5)
        expect(Math.abs(getMiddle(buttonBox) - getMiddle(box))).toBeLessThan(1.5)
        // Only the 12px of the box around the taller of the two.
        expect(box.height).toBeCloseTo(Math.max(textBox.height, buttonBox.height) + 24, 0)
        // The lines have 20px: two at 360px, and three on the narrowest phone.
        expect(textBox.height).toBeLessThanOrEqual(width < 360 ? 60 : 40)
        // It does not compete with the button that saves.
        expect(buttonBox.height).toBe(36)
        expect(buttonBox.width).toBeLessThan(save.width / 2)
        expectTapArea(button, 44)
      })
    }
  }
})

for (const width of [336, 1024]) {
  test(`each meal stays on the line of its calories (${width})`, async () => {
    await resize(width)
    await openBuilder(withGoals(withMeals({ kind: "typed", lunch: 1050, dinner: 1000 })))
    for (const [meal, calories] of [
      ["almoço", "1050 kcal"],
      ["janta", "1000 kcal"],
    ] as const) {
      const number = page.getByText(calories, { exact: true })
      await expect.element(number).toBeVisible()
      const together = page.getByText(new RegExp(`^${meal} ${calories}`)).element()
      expect(together.getBoundingClientRect().height).toBeLessThan(
        number.element().getBoundingClientRect().height * 1.5
      )
    }
  })
}

for (const width of [1440, 1024, 480, 390, 360, 320]) {
  test(`the largest numbers fit at ${width}px`, async () => {
    await resize(width)
    const goals: Goals = {
      ...TWO_MEALS,
      macros: { kind: "preset", preset: "fewerCarbs" },
    }
    await openBuilder(withGoals(goals))
    await type(kcal, "9999")
    await add(LONG, RICE, BEANS)
    await settle()
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width)
    const bars = (["protein", "carbs", "fat", "fiber"] as const).map(measureBar)
    if (width >= 1024) {
      // One below the other, whatever the numbers.
      expect(new Set(bars.map(({ left }) => Math.round(left))).size).toBe(1)
      expect(new Set(bars.map(({ right }) => Math.round(right))).size).toBe(1)
    }
    for (const amount of page.getByRole("definition").elements()) {
      const row = amount.parentElement
      if (!row) throw new Error("an amount outside its row")
      const { left, right } = row.getBoundingClientRect()
      for (const text of amount.querySelectorAll("span:not(.sr-only)")) {
        expect(text.getBoundingClientRect().right).toBeLessThanOrEqual(right + 0.5)
        expect(text.getBoundingClientRect().left).toBeGreaterThanOrEqual(left - 0.5)
      }
    }
  })
}

async function resize(width: number) {
  const { innerWidth, innerHeight } = window
  onTestFinished(() => page.viewport(innerWidth, innerHeight))
  await page.viewport(width, 800)
}
