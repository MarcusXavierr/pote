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
const notice = page.getByText(/^Meta padrão:/)
const link = page.getByRole("link", { name: "Mudar metas", exact: true })
const question = page.getByText("Usou óleo ou azeite no preparo?")
/** In place of the question while the olive oil is in the pot. */
const counted = page.getByText(/^Você usou óleo no preparo/)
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
      await expect.element(notice).toHaveTextContent("Meta padrão: 2100 kcal por dia")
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

describe("the notice goes from one side of the card to the other on a phone, and is beside the calories on a computer", () => {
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

        const text = change.element().previousElementSibling?.firstChild
        const words = text?.textContent ?? ""
        const start = words.indexOf("2100")
        if (!text || start < 0) throw new Error("the notice has no calories")
        const nutrients = page.getByRole("term").first().element().closest("dl")
        const measure = () => {
          const lines = getLines(text, 0, words.length)
          const links = change.element().querySelector("span")?.getClientRects() ?? []
          const [first, linkBox, content] = [lines[0], links[0], nutrients?.getBoundingClientRect()]
          if (!first || !linkBox || !content) throw new Error("a part has no box")
          return {
            linesOfTheNumber: getLines(text, start, start + "2100 kcal".length).length,
            linesOfTheLink: links.length,
            endsAtTheRight: Math.abs(linkBox.right - content.right) < 1,
            startsAtTheLeft: Math.abs(first.left - content.left) < 1,
            isOneRow: lines.length === 1 && Math.abs(linkBox.top - first.top) < 1,
          }
        }
        await expect.poll(measure).toEqual({
          linesOfTheNumber: 1,
          linesOfTheLink: 1,
          endsAtTheRight: true,
          startsAtTheLeft: width < 1024,
          isOneRow: width === 360 || width === 390,
        })
        expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(viewport)
        if (width === 1024) {
          const region = page.getByRole("region", { name: m.pot_kcal(), exact: true })
          await expect.poll(() => region.element().clientHeight).toBe(560)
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
const getTipHeight = () => getTip().getBoundingClientRect().height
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
    await expect
      .element(counted)
      .toHaveTextContent("Você usou óleo no preparo, então contamos 10 g de azeite.")
    await expectEnoughContrast()

    await undo.click()
    await expect.element(getGrams(OIL)).not.toBeInTheDocument()
    await expect.element(getGrams(RICE)).toHaveValue("508")
    await expect.element(question).toBeVisible()
    await expect.element(counted).not.toBeInTheDocument()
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

  test("asking again while it closes opens it from there", async () => {
    await openWithRice()
    await expect.element(addOil).toBeVisible()
    await settle()
    const { height } = getTip().getBoundingClientRect()
    press(getLock(RICE))
    await expect.poll(() => holdTip(80)).not.toBe(0)
    const middle = getTip().getBoundingClientRect().height
    expect(middle).toBeGreaterThan(1)
    expect(middle).toBeLessThan(height - 1)
    expect(getTip().inert).toBe(true)

    press(getLock(RICE))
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

describe("the message about the oil", () => {
  test("follows the olive oil of the pot, wherever it came from", async () => {
    await openBuilder({
      potDraftStore: createStore(
        createSaved([
          [RICE, 425],
          [OIL, 12],
        ])
      ),
    })
    await expect.element(counted).toMatchTextContent(/contamos 12\sg de azeite/)
    await expect.element(counted).toBeVisible()
    await expect.element(question).not.toBeVisible()
    await expect.element(addOil).not.toBeInTheDocument()

    await type(getGrams(OIL), "20")
    await expect.element(counted).toMatchTextContent(/contamos 20\sg de azeite/)
    await type(getGrams(OIL), "0")
    await expect.element(counted).not.toBeVisible()
    await getRemove(OIL).click()
    await expect.element(question).toBeVisible()
    await expect.element(counted).not.toBeInTheDocument()
  })

  test("does not come with another fat", async () => {
    await openWithRice()
    await expect.element(question).toBeVisible()
    await add(LONG)
    await expect.element(question).not.toBeVisible()
    await expect.element(counted).not.toBeInTheDocument()
  })

  test("is not one more announcement", async () => {
    await openWithRice()
    await addOil.click()
    await expect.element(counted).toBeVisible()
    expect(counted.element().closest("output, [aria-live], [role=status], [role=alert]")).toBeNull()
    const spoken = [...document.querySelectorAll("output, [aria-live], [role=alert]")]
    expect(spoken.filter(({ textContent }) => /azeite/i.test(textContent))).toHaveLength(1)
  })

  for (const locale of ["pt-BR", "en"] as const) {
    for (const width of [320, 360, 390, 1024, 1440]) {
      test(`takes the place of the question and moves nothing, ${locale} at ${width}px`, async () => {
        onTestFinished(() => overwriteGetLocale(() => "pt-BR"))
        overwriteGetLocale(() => locale)
        // Below `lg` the page has 16px at each side, and here there are 24.
        await resize(width < 1024 ? width + 16 : width)
        holdMotion()
        await openWithRice()
        const button = page.getByRole("button", { name: m.pot_oil_add_spoken({ grams: "10" }) })
        const save = page.getByRole("button", { name: m.lunchbox_save() })
        const region = page.getByRole("region", { name: m.pot_kcal(), exact: true })
        await expect.element(button).toBeVisible()
        await settle()
        const measure = (box: Element) => {
          const { top, height } = region.element().getBoundingClientRect()
          const place = box.getBoundingClientRect()
          return [
            height,
            place.top - top,
            place.height,
            save.element().getBoundingClientRect().top - top,
          ]
        }
        const asking = page.getByText(m.pot_oil_question()).element().closest("div")
        if (!asking) throw new Error("the question has no box")
        const before = measure(asking)

        press(button)
        const text = page.getByText(m.pot_oil_counted({ grams: "10" }))
        await expect.element(text).toBeVisible()
        const box = text.element().parentElement
        if (!box) throw new Error("the message has no box")
        for (const frame of await watchFrames(() => measure(box))) expect(frame).toEqual(before)
        // With room for its border, and in the middle also when it takes only one line.
        const { height } = text.element().getBoundingClientRect()
        const [, , boxHeight = 0] = before
        expect(height).toBeLessThanOrEqual(boxHeight - 16)
        expect(getMiddle(text.element().getBoundingClientRect())).toBeCloseTo(
          getMiddle(box.getBoundingClientRect()),
          0
        )
        if (width === 1440) expect(height).toBe(20)
        await expectEnoughContrast()
      })
    }
  }
})

test("the message keeps its box with more grams than the question offers", async () => {
  await resize(376)
  await openWithRice()
  await addOil.click()
  await expect.element(counted).toBeVisible()
  await settle()
  const height = getTipHeight()
  await type(getGrams(OIL), "50")
  await type(kcal, "3000")
  await type(getGrams(OIL), "150")
  await expect.element(counted).toMatchTextContent(/contamos 150\sg de azeite/)
  await expect.poll(getTipHeight).toBe(height)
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

/** Of each nutrient, from the top of the card, so that nothing above it counts. */
const getBoxes = () => {
  const { top } = card.element().getBoundingClientRect()
  return page
    .getByRole("term")
    .elements()
    .map((name) => {
      const box = (name.parentElement ?? name).getBoundingClientRect()
      return [box.left, box.top - top, box.width, box.height].map(Math.round)
    })
}

describe("the nutrients keep their places when the pot is read", () => {
  for (const width of [320, 360, 390, 768, 1024, 1440]) {
    for (const [name, saved] of [
      ["default", null],
      ["saved", TWO_MEALS],
    ] as const) {
      test(`${name} goals at ${width}px`, async () => {
        // Below `lg` the page has 16px at each side, and here there are 24.
        await resize(width < 1024 ? width + 16 : width)
        const reading = createSlow<Goals | null>()
        await openBuilder({
          goalsStore: { read: () => reading.promise, save: async () => {} },
          potDraftStore: createStore(createSaved([[RICE, 508]])),
        })
        await expect.element(legend).toBeInTheDocument()
        await document.fonts.ready
        const before = getBoxes()
        reading.finish(saved)
        await expect.element(kcal).toBeVisible()
        await expect.poll(getBoxes).toEqual(before)

        const [protein = [], carbs = [], fat = [], fiber = []] = before
        const tops = [protein, carbs, fat, fiber].map(([, top]) => top)
        if (width < 1024) {
          // Three equal boxes, and the fiber below them over the whole width.
          expect(new Set(tops.slice(0, 3)).size).toBe(1)
          expect(Math.abs((protein[2] ?? 0) - (fat[2] ?? 0))).toBeLessThanOrEqual(1)
          expect(fiber[2]).toBeGreaterThan(3 * (carbs[2] ?? 0))
          expect(fiber[3]).toBe(44)
        } else {
          // Four rows of 24px, with 10 between them.
          expect(tops.map((top) => (top ?? 0) - (tops[0] ?? 0))).toEqual([0, 34, 68, 102])
        }
      })
    }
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
  expect(drawing?.clientHeight).toBe(560)
  expect(beside?.clientHeight).toBe(560)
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

for (const width of [1440, 1024, 390, 360, 320]) {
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
