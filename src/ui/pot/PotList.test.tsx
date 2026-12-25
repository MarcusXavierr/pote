import { describe, expect, test } from "vitest"
import { page } from "vitest/browser"
import type { Food } from "../../core/domain/food"
import type { SavedPot } from "../../core/domain/potEditor"
import { renderWithPorts } from "../renderWithPorts"
import { afterPaint, preferReducedMotion } from "../testing"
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

async function openPot() {
  await renderWithPorts(<PotBuilder />, {
    foodCatalog: { sources: [], load: async () => FOODS },
    potDraftStore: { read: async () => SAVED, save: async () => {} },
  })
  await expect.element(getRemove(CHICKEN)).toBeInTheDocument()
  await afterPaint()
}

const getRow = ({ id }: Food) => {
  const row = document.querySelector<HTMLElement>(`[data-food="${id}"]`)
  if (!row) throw new Error(`${id} is not in the list`)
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

async function watch<T>(measure: () => T, frames = 30): Promise<T[]> {
  const seen: T[] = []
  for (let frame = 0; frame < frames; frame++) {
    await afterPaint()
    seen.push(measure())
  }
  return seen
}

/**
 * It starts near `from`, ends at the last value, and only goes in one direction, with no jump. The first steps are
 * the largest, and a slow computer loses a frame there.
 */
function expectSlide(tops: number[], from: number) {
  const to = tops.at(-1) ?? Number.NaN
  const direction = Math.sign(to - from)
  const path = [from, ...tops]
  const steps = path.slice(1).map((top, index) => (top - (path[index] ?? top)) * direction)
  expect(Math.min(...steps)).toBeGreaterThan(-0.5)
  expect(Math.max(...steps)).toBeLessThan(Math.abs(to - from) * 0.9)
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
    const seen = await watch(() => ({ top: getTop(BEANS), opacity: getOpacity(LONG) }))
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
    await afterPaint()
    expect(getRow(RICE).closest("[inert]")).not.toBeNull()
    const seen = await watch(() => ({ top: getTop(CHICKEN), height: well?.offsetHeight ?? 0 }))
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
    await watch(() => null, 4)
    const middle = getTop(CHICKEN)
    press(undo)
    const [first = Number.NaN] = await watch(() => getTop(CHICKEN), 1)
    expect(Math.abs(first - middle)).toBeLessThan(30)
    const tops = await watch(() => getTop(CHICKEN))
    expect(tops.at(-1)).toBeGreaterThan(middle)
    expect(document.querySelectorAll("[data-food]")).toHaveLength(3)
  })

  test("the last one leaves from its place, inside the background", async () => {
    await openPot()
    for (const food of [BEANS, RICE]) {
      press(getRemove(food))
      await watch(() => null)
    }
    const { top } = getRow(CHICKEN).getBoundingClientRect()
    press(getRemove(CHICKEN))
    await afterPaint()
    expect(Math.abs(getRow(CHICKEN).getBoundingClientRect().top - top)).toBeLessThan(8)
    await watch(() => null)
    expect(document.querySelectorAll("[data-food]")).toHaveLength(0)
    await expect.element(page.getByText(/^Seu pote tá vazio/)).toBeVisible()
  })

  test("undoing the first one never shows the empty message over it", async () => {
    await renderWithPorts(<PotBuilder />, {
      foodCatalog: { sources: [], load: async () => FOODS },
    })
    await search.fill(RICE.name)
    await page.getByRole("button", { name: `Pôr no pote: ${RICE.name}` }).click()
    await watch(() => null)
    press(undo)
    const message = page.getByText(/^Seu pote tá vazio/)
    const seen = await watch(() => ({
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
    const tops = await watch(() => Math.round(getTop(CHICKEN)))
    const to = tops.at(-1)
    expect(to).toBeLessThan(from - 40)
    expect(tops.filter((top) => top !== to)).toEqual([])

    press(undo)
    const back = await watch(() => Math.round(getTop(CHICKEN)))
    expect(new Set(back).size).toBe(1)
  })
})
