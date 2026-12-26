import { describe, expect, onTestFinished, test } from "vitest"
import { page } from "vitest/browser"
import type { Food } from "../../core/domain/food"
import {
  afterPaint,
  expectSlide,
  getLettersMiddle,
  holdMotion,
  nextFrame,
  preferReducedMotion,
  press,
  returnToTab,
  watchFrames,
} from "../testing"
import {
  createSaved,
  createStore,
  getAdd,
  getRemove,
  list as region,
  openBuilder,
  search,
  undo,
} from "./testBuilder"
import { BEANS, CHICKEN, LONG, RICE } from "./testFoods"

const SAVED = createSaved([
  [BEANS, 100],
  [RICE, 100],
  [CHICKEN, 100],
])

/** The pot with its animations held: they only move with `nextFrame` and `watchFrames`. */
async function openPot(store = createStore(SAVED)) {
  holdMotion()
  await openBuilder({ potDraftStore: store })
  await expect.element(getRemove(CHICKEN)).toBeInTheDocument()
  await afterPaint()
}

const findRow = ({ id }: Food) => document.querySelector<HTMLElement>(`[data-food="${id}"]`)

const getRow = (food: Food) => {
  const row = findRow(food)
  if (!row) throw new Error(`${food.id} is not in the list`)
  return row
}

/** From the top of the list, because the search above it changes its height. */
const getTop = (food: Food) => {
  const list = getRow(food).closest("ul")
  return getRow(food).getBoundingClientRect().top - (list?.getBoundingClientRect().top ?? 0)
}

/** What wraps the row fades, and not the row itself. */
const getOpacity = (food: Food) =>
  Number(getComputedStyle(getRow(food).parentElement ?? getRow(food)).opacity)

describe("the rows", () => {
  test("make room for a new one, which fades in", async () => {
    await openPot()
    await search.fill(LONG.name)
    await expect.element(getAdd(LONG)).toBeInTheDocument()
    const from = getTop(BEANS)
    press(getAdd(LONG))
    const seen = await watchFrames(() => ({ top: getTop(BEANS), opacity: getOpacity(LONG) }))
    expectSlide(
      seen.map(({ top }) => top),
      from
    )
    const opacities = seen.map(({ opacity }) => opacity)
    expect(opacities[0]).toBeLessThan(0.5)
    expect(opacities).toEqual(opacities.toSorted((a, b) => a - b))
    expect(opacities.at(-1)).toBe(1)
    expect(getTop(BEANS)).toBeGreaterThan(from + 40)
  })

  test("close the gap of one that leaves, which nobody can reach any more", async () => {
    await openPot()
    const from = getTop(CHICKEN)
    const well = getRow(CHICKEN).closest("ul")?.parentElement
    const wellHeight = well?.offsetHeight ?? 0
    press(getRemove(RICE))
    const seen = await watchFrames(() => ({
      top: getTop(CHICKEN),
      height: well?.offsetHeight ?? 0,
      leaving: document.querySelector("li[inert]")?.contains(findRow(RICE)) ?? false,
    }))
    expect(seen[0]?.leaving).toBe(true)
    expectSlide(
      seen.map(({ top }) => top),
      from
    )
    // The background goes with them, or a row would be outside it for a moment.
    expectSlide(
      seen.map(({ height }) => height),
      wellHeight
    )
    expect(well?.style.height).toBe("")
    expect(document.querySelectorAll("[data-food]")).toHaveLength(2)
  })

  test("a change in the middle goes on from what is on the screen", async () => {
    await openPot()
    press(getRemove(BEANS))
    await watchFrames(() => null, 4)
    const middle = getTop(CHICKEN)
    press(undo)
    const [first = Number.NaN] = await watchFrames(() => getTop(CHICKEN), 1)
    expect(Math.abs(first - middle)).toBeLessThan(1)
    const tops = await watchFrames(() => getTop(CHICKEN))
    expect(tops.at(-1)).toBeGreaterThan(middle)
    expect(document.querySelectorAll("[data-food]")).toHaveLength(3)
  })

  test("one that is leaving stays in its place when one above it leaves too", async () => {
    await openPot()
    press(getRemove(RICE))
    await nextFrame(0)
    await nextFrame(50)
    const top = getTop(RICE)
    press(getRemove(BEANS))
    await nextFrame(0)
    expect(Math.abs(getTop(RICE) - top)).toBeLessThan(1)
  })

  test("the last one leaves from its place, inside the background", async () => {
    await openPot()
    for (const food of [BEANS, RICE]) {
      press(getRemove(food))
      await watchFrames(() => null)
    }
    const { top } = getRow(CHICKEN).getBoundingClientRect()
    press(getRemove(CHICKEN))
    await nextFrame(0)
    expect(Math.abs(getRow(CHICKEN).getBoundingClientRect().top - top)).toBeLessThan(1)
    // Its own movement while it leaves is 6px.
    await nextFrame(80)
    expect(Math.abs(getRow(CHICKEN).getBoundingClientRect().top - top)).toBeLessThan(8)
    await watchFrames(() => null)
    expect(document.querySelectorAll("[data-food]")).toHaveLength(0)
  })

  test("a loaded pot has no animation", async () => {
    await openPot()
    const list = getRow(RICE).closest("ul")
    expect(list?.parentElement?.style.height).toBe("")
    for (const food of [BEANS, RICE, CHICKEN]) {
      expect(getOpacity(food)).toBe(1)
      expect(getRow(food).closest("li")?.style.transform).toBe("")
    }
  })

  test("a pot that opens in the place of another one has no animation", async () => {
    const store = createStore(SAVED)
    await openPot(store)
    await store.save(createSaved([[LONG, 100]]))
    returnToTab()
    await expect.element(getRemove(LONG)).toBeInTheDocument()
    expect(document.querySelectorAll("[data-food]")).toHaveLength(1)
    const opacities = await watchFrames(() => getOpacity(LONG))
    expect(new Set(opacities)).toEqual(new Set([1]))
  })

  test("nothing moves for people who prefer less motion", async () => {
    await preferReducedMotion()
    await openPot()
    const from = getTop(CHICKEN)
    press(getRemove(RICE))
    const tops = await watchFrames(() => Math.round(getTop(CHICKEN)))
    const to = tops.at(-1)
    expect(to).toBeLessThan(from - 40)
    expect(tops.filter((top) => top !== to)).toEqual([])

    press(undo)
    const back = await watchFrames(() => Math.round(getTop(CHICKEN)))
    // The second change in a row, which has to end in its place too, or a row covers another.
    expect(new Set(back)).toEqual(new Set([Math.round(from)]))
    // Free to follow the rows when the window changes size.
    expect(getRow(CHICKEN).closest("ul")?.parentElement?.style.height).toBe("")
  })
})

for (const width of [320, 360, 390, 1440]) {
  test(`"Desfazer" is in the middle of the title, and the line below has the whole width, at ${width}px`, async () => {
    const { innerWidth, innerHeight } = window
    onTestFinished(() => page.viewport(innerWidth, innerHeight))
    // The page has 16px at each side of a phone, and here there are 24.
    await page.viewport(width + 16, 800)
    await openPot()
    const title = region.getByRole("heading", { name: "No pote" }).element()
    // The letters move when their font arrives.
    await expect
      .poll(() => {
        const { top, height } = undo.element().getBoundingClientRect()
        return Math.abs(top + height / 2 - getLettersMiddle(title))
      })
      .toBeLessThan(1)
    const button = undo.element().getBoundingClientRect()
    const line = region.getByRole("status").element()
    const { left, right } = region.element().getBoundingClientRect()
    expect(button.right).toBeCloseTo(right, 0)
    expect(line.getBoundingClientRect().left).toBeCloseTo(left, 0)
    expect(line.getBoundingClientRect().right).toBeCloseTo(right, 0)
    // The letters start 4px below the top of their line.
    if (width < 640) {
      expect(line.getBoundingClientRect().top + 4).toBeGreaterThan(button.bottom)
    }
  })
}
