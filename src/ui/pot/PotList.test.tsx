import { describe, expect, test } from "vitest"
import { page } from "vitest/browser"
import type { Food } from "../../core/domain/food"
import type { SavedPot } from "../../core/domain/potEditor"
import { renderWithPorts } from "../renderWithPorts"
import { afterPaint, holdMotion, nextFrame, preferReducedMotion, watchFrames } from "../testing"
import { PotBuilder } from "./PotBuilder"
import { BEANS, CHICKEN, FOODS, LONG, RICE } from "./testFoods"

const SAVED: SavedPot = {
  kcal: 650,
  kcalTyped: false,
  proteinPerKcal: 0.075,
  foods: [BEANS, RICE, CHICKEN].map(({ id }) => ({
    id,
    grams: 100,
    locked: false,
    moved: false,
    base: 100,
  })),
}

const undo = page.getByRole("button", { name: "Desfazer" })
const search = page.getByRole("searchbox")
const getRemove = ({ name }: Food) => page.getByRole("button", { name: `Tirar ${name} do pote` })

/** The pot with its animations held: they only move with `nextFrame` and `watchFrames`. */
async function openPot() {
  holdMotion()
  await renderWithPorts(<PotBuilder />, {
    foodCatalog: { sources: [], load: async () => FOODS },
    potDraftStore: { read: async () => SAVED, save: async () => {} },
  })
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

/** Without the waiting of a real click, which would miss the first frames. */
function press(button: ReturnType<typeof getRemove>) {
  const element = button.element()
  if (element instanceof HTMLElement) element.click()
}

/** It starts at `from`, ends at the last value, and only goes in one direction, in small steps. */
function expectSlide(tops: number[], from: number) {
  const to = tops.at(-1) ?? Number.NaN
  const direction = Math.sign(to - from)
  const steps = tops.slice(1).map((top, index) => (top - (tops[index] ?? top)) * direction)
  expect(Math.abs((tops[0] ?? Number.NaN) - from)).toBeLessThan(1)
  expect(Math.min(...steps)).toBeGreaterThan(-0.5)
  expect(Math.max(...steps)).toBeLessThan(Math.abs(to - from) / 2)
  expect(new Set(tops.map(Math.round)).size).toBeGreaterThan(4)
}

describe("the rows", () => {
  test("make room for a new one, which fades in", async () => {
    await openPot()
    await search.fill(LONG.name)
    const add = page.getByRole("button", { name: `Pôr no pote: ${LONG.name}` })
    await expect.element(add).toBeInTheDocument()
    const from = getTop(BEANS)
    press(add)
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
    await expect.element(page.getByText(/^Seu pote tá vazio/)).toBeVisible()
  })

  test("undoing the first one never shows the empty message over it", async () => {
    holdMotion()
    await renderWithPorts(<PotBuilder />, {
      foodCatalog: { sources: [], load: async () => FOODS },
    })
    await search.fill(RICE.name)
    await page.getByRole("button", { name: `Pôr no pote: ${RICE.name}` }).click()
    await watchFrames(() => null)
    press(undo)
    const message = page.getByText(/^Seu pote tá vazio/)
    const seen = await watchFrames(() => ({
      hasRow: document.querySelector("[data-food]") !== null,
      message: Number(getComputedStyle(message.element().parentElement ?? document.body).opacity),
    }))
    expect(seen[0]?.hasRow).toBe(true)
    for (const { hasRow, message: opacity } of seen) if (hasRow) expect(opacity).toBeLessThan(0.1)
    expect(seen.at(-1)).toEqual({ hasRow: false, message: 1 })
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
    expect(new Set(back).size).toBe(1)
  })
})
