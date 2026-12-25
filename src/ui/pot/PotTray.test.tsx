import { describe, expect, test } from "vitest"
import { page } from "vitest/browser"
import type { Food } from "../../core/domain/food"
import {
  afterPaint,
  expectSlide,
  holdMotion,
  preferReducedMotion,
  press,
  returnToTab,
  watchFrames,
} from "../testing"
import {
  createSaved,
  createStore,
  getAdd,
  getGrams,
  getMore,
  getRemove,
  openBuilder,
  search,
  type,
  undo,
} from "./testBuilder"
import { BEANS, BROCCOLI, CHICKEN, RICE } from "./testFoods"

const message = page.getByText(/^Seu pote está vazio/)

const findBlock = ({ id }: Food) => document.querySelector<HTMLElement>(`[data-block="${id}"]`)

/** Where the block is on the screen, and how much of it can be seen. */
function look(food: Food) {
  const block = findBlock(food)
  if (!block?.parentElement) throw new Error(`${food.id} has no block`)
  const { left, top, width, height } = block.getBoundingClientRect()
  return {
    left,
    top,
    width,
    height,
    opacity: Number(getComputedStyle(block.parentElement).opacity),
  }
}

const getLevel = (food: Food) =>
  Number(getComputedStyle(findBlock(food)?.parentElement ?? document.body).zIndex)

const isNear = (a: ReturnType<typeof look>, b: ReturnType<typeof look>) =>
  (["left", "top", "width", "height"] as const).every((side) => Math.abs(a[side] - b[side]) < 1)

const getMessageOpacity = () => {
  const text = message.elements()[0]
  return text ? Number(getComputedStyle(text.closest("[data-message]") ?? text).opacity) : 0
}

const SAVED = createSaved([
  [BEANS, 158],
  [RICE, 282],
  [CHICKEN, 107],
])

/** The pot with its animations held: they only move with `watchFrames`. */
async function openPot(store = createStore(SAVED)) {
  holdMotion()
  await openBuilder({ potDraftStore: store })
  await expect.element(getGrams(CHICKEN)).toBeInTheDocument()
  await afterPaint()
}

async function findInSearch(food: Food) {
  await search.fill(food.name)
  await expect.element(getAdd(food)).toBeInTheDocument()
}

async function expectStill(food: Food) {
  const seen = await watchFrames(() => look(food))
  const last = seen.at(-1)
  expect(seen.filter((block) => block.opacity !== 1 || !last || !isNear(block, last))).toEqual([])
}

describe("the blocks", () => {
  test("make room for a new one, which appears in its place", async () => {
    await openPot()
    await findInSearch(BROCCOLI)
    const { width } = look(RICE)
    press(getAdd(BROCCOLI))
    const seen = await watchFrames(() => ({ rice: look(RICE).width, added: look(BROCCOLI) }))
    expectSlide(
      seen.map(({ rice }) => rice),
      width
    )
    const opacities = seen.map(({ added }) => added.opacity)
    expect(opacities[0]).toBeLessThan(0.1)
    expect(opacities).toEqual(opacities.toSorted((a, b) => a - b))
    expect(opacities.at(-1)).toBe(1)
    const last = look(BROCCOLI)
    for (const { added } of seen) {
      expect(Math.abs(added.left + added.width / 2 - (last.left + last.width / 2))).toBeLessThan(1)
    }
    expect(last.width).toBeGreaterThan((seen[0]?.added.width ?? 0) + 1)
  })

  test("are not covered by a new one while they move away, and then a small one is on top", async () => {
    await openPot()
    await findInSearch(BROCCOLI)
    press(getAdd(BROCCOLI))
    const levels = await watchFrames(() => [BROCCOLI, RICE].map(getLevel))
    // Until it is almost opaque.
    for (const [added = 0, rice = 0] of levels.slice(0, 12)) expect(added).toBeLessThan(rice)
    const [added = 0, rice = 0] = levels.at(-1) ?? []
    expect(added).toBeGreaterThan(rice)
  })

  test("take the space of one that leaves, which fades and cannot be tapped", async () => {
    await openPot()
    const { width } = look(RICE)
    press(getRemove(BEANS))
    const seen = await watchFrames(() => {
      const leaving = findBlock(BEANS)
      return {
        rice: look(RICE).width,
        opacity: leaving ? look(BEANS).opacity : 0,
        canTap: leaving?.closest("[inert]") === null,
      }
    })
    expectSlide(
      seen.map(({ rice }) => rice),
      width
    )
    const opacities = seen.map(({ opacity }) => opacity)
    expect(opacities[0]).toBe(1)
    expect(opacities).toEqual(opacities.toSorted((a, b) => b - a))
    expect(new Set(opacities).size).toBeGreaterThan(4)
    expect(seen.filter(({ canTap }) => canTap)).toEqual([])
    expect(findBlock(BEANS)).toBeNull()
  })

  test("move together when the grams change", async () => {
    await openPot()
    const before = [BEANS, RICE, CHICKEN].map(look)
    await type(getGrams(CHICKEN), "200")
    const seen = await watchFrames(() => [BEANS, RICE, CHICKEN].map(look))
    const after = seen.at(-1) ?? []
    for (const [index, start] of before.entries()) {
      const heights = seen.map((blocks) => blocks[index]?.height ?? 0)
      const widths = seen.map((blocks) => blocks[index]?.width ?? 0)
      const isTaller = Math.abs((after[index]?.height ?? 0) - start.height) > 20
      expectSlide(isTaller ? heights : widths, isTaller ? start.height : start.width)
      expect(seen.every((blocks) => blocks[index]?.opacity === 1)).toBe(true)
    }
  })

  test("a change in the middle goes on from what is on the screen", async () => {
    await openPot()
    press(getRemove(BEANS))
    await watchFrames(() => null, 5)
    const middle = [BEANS, RICE, CHICKEN].map(look)
    expect(middle[0]?.opacity).toBeLessThan(1)
    press(undo)
    const [first = []] = await watchFrames(() => [BEANS, RICE, CHICKEN].map(look), 1)
    for (const [index, block] of middle.entries()) {
      const now = first[index]
      if (!now) throw new Error("There are 3 blocks")
      expect(isNear(now, block)).toBe(true)
      expect(Math.abs(now.opacity - block.opacity)).toBeLessThan(0.1)
    }
    await watchFrames(() => null)
    expect([BEANS, RICE, CHICKEN].map((food) => look(food).opacity)).toEqual([1, 1, 1])
    expect(findBlock(BEANS)?.closest("[inert]")).toBeNull()
  })

  test("fast taps on + end in the last place, with no queue", async () => {
    await openPot()
    for (let tap = 0; tap < 10; tap++) {
      press(getMore(CHICKEN))
      await watchFrames(() => null, 3)
    }
    const seen = await watchFrames(() => look(CHICKEN))
    const last = seen.at(-1)
    // 280 ms, from the last tap.
    const settled = seen[18]
    expect(settled && last && isNear(settled, last)).toBe(true)
  })

  test("do not move when a pot opens, also in the place of another one", async () => {
    const store = createStore(SAVED)
    await openPot(store)
    await expectStill(RICE)
    await store.save(
      createSaved([
        [BROCCOLI, 80],
        [CHICKEN, 390],
      ])
    )
    returnToTab()
    await expect.element(getGrams(BROCCOLI)).toBeInTheDocument()
    expect(findBlock(RICE)).toBeNull()
    await expectStill(CHICKEN)
    await expectStill(BROCCOLI)
  })

  test("are never between two places for people who prefer less motion", async () => {
    await preferReducedMotion()
    await openPot()
    const before = look(RICE)
    press(getRemove(BEANS))
    const seen = await watchFrames(() => look(RICE))
    const after = seen.at(-1) ?? before
    expect(isNear(before, after)).toBe(false)
    expect(seen.filter((block) => !isNear(block, after))).toEqual([])

    press(undo)
    const back = await watchFrames(() => [look(RICE), look(BEANS)] as const)
    const end = back.at(-1)
    expect(back.filter(([rice]) => !isNear(rice, before))).toEqual([])
    expect(back.filter(([, beans]) => !end || !isNear(beans, end[1]))).toEqual([])
  })
})

describe("the text of the empty tray", () => {
  test("never covers the last block, which leaves first", async () => {
    await openPot(createStore(createSaved([[CHICKEN, 409]])))
    press(getRemove(CHICKEN))
    const seen = await watchFrames(() => ({
      hasBlock: findBlock(CHICKEN) !== null,
      opacity: getMessageOpacity(),
    }))
    expect(seen[0]?.hasBlock).toBe(true)
    for (const { hasBlock, opacity } of seen) if (hasBlock) expect(opacity).toBeLessThan(0.1)
    expect(seen.some(({ opacity }) => opacity > 0.1 && opacity < 0.9)).toBe(true)
    expect(seen.at(-1)).toEqual({ hasBlock: false, opacity: 1 })
  })

  test("does not fade in a pot that starts empty, and the first food replaces it at once", async () => {
    holdMotion()
    await openBuilder()
    await expect.element(undo).toBeInTheDocument()
    expect(getMessageOpacity()).toBe(1)
    await findInSearch(RICE)
    press(getAdd(RICE))
    const seen = await watchFrames(() => message.elements().length)
    expect(new Set(seen)).toEqual(new Set([0]))
    expect(look(RICE).opacity).toBe(1)
  })
})
