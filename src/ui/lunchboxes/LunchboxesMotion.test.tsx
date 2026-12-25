import { describe, expect, onTestFinished, test } from "vitest"
import { page } from "vitest/browser"
import { FOODS } from "../pot/testFoods"
import { renderWithPorts } from "../renderWithPorts"
import {
  afterPaint,
  expectSlide,
  holdMotion,
  nextFrame,
  preferReducedMotion,
  press,
  watchFrames,
} from "../testing"
import { LunchboxesPage } from "./LunchboxesPage"
import { createLunchbox, createLunchboxes } from "./testLunchboxes"

const IDS = ["a", "b", "c", "d"] as const
type Id = (typeof IDS)[number]

const STORED = IDS.map((id, index) =>
  createLunchbox({
    id,
    // Different heights, because each name can take two lines.
    name: id === "a" ? "Frango empanado com purê de batata e legumes no vapor" : `Marmita ${id}`,
    savedAt: `2026-12-${20 - index}T12:00:00.000Z`,
  })
)

const undo = page.getByRole("button", { name: "Desfazer" })

const findCard = (id: string) => document.getElementById(`lunchbox-${id}`)?.closest("article")
function getCard(id: string) {
  const card = findCard(id)
  if (!card) throw new Error(`${id} is not in the list`)
  return card
}

/** From the corner of the list, because what is above it can change. */
function getPlace(id: string) {
  const card = getCard(id).getBoundingClientRect()
  const list = getCard(id).closest("ul")?.getBoundingClientRect()
  return { left: card.left - (list?.left ?? 0), top: card.top - (list?.top ?? 0) }
}

const getOpacity = (id: string) =>
  Number(getComputedStyle(getCard(id).parentElement ?? getCard(id)).opacity)

const act = (id: Id, item: string) => {
  // Without opening the menu, whose waiting would miss the first frames.
  const buttons = [...getCard(id).querySelectorAll("button")]
  buttons.find((button) => button.textContent === item)?.click()
}

const remove = async (id: Id) => {
  act(id, "Excluir")
  await expect.poll(() => findCard(id)?.closest("li")?.inert ?? true).toBe(true)
}

async function openList(width: number) {
  const { innerWidth, innerHeight } = window
  onTestFinished(() => page.viewport(innerWidth, innerHeight))
  await page.viewport(width, 900)
  holdMotion()
  await renderWithPorts(<LunchboxesPage />, {
    foodCatalog: { sources: [], load: async () => FOODS },
    lunchboxStore: createLunchboxes(...STORED),
  })
  await expect.element(page.getByRole("button", { name: "Usar" }).first()).toBeEnabled()
  await afterPaint()
}

const getParts = () => {
  const card = getCard("b")
  const { top } = card.getBoundingClientRect()
  return [...card.querySelectorAll("h2, p, button")].map((part) =>
    Math.round(part.getBoundingClientRect().top - top)
  )
}

describe("the cards", () => {
  test("in one column close the gap of one that is deleted, which nobody can reach any more", async () => {
    await openList(360)
    const from = getPlace("b")
    await remove("a")
    const seen = await watchFrames(() => getPlace("b"))
    expectSlide(
      seen.map(({ top }) => top),
      from.top
    )
    expect(new Set(seen.map(({ left }) => left)).size).toBe(1)
    expect(getPlace("b").top).toBeCloseTo(0, 0)
    expect(findCard("a")).toBeUndefined()
  })

  test("in three columns go to the place of the one before, also in another line", async () => {
    await openList(1280)
    const [b, d] = [getPlace("b"), getPlace("d")]
    const size = getCard("a").getBoundingClientRect()
    await remove("a")
    const seen = await watchFrames(() => ({
      b: getPlace("b"),
      d: getPlace("d"),
      leaving: findCard("a")?.getBoundingClientRect(),
    }))
    expectSlide(
      seen.map((frame) => frame.b.left),
      b.left
    )
    expectSlide(
      seen.map((frame) => frame.d.left),
      d.left
    )
    expectSlide(
      seen.map((frame) => frame.d.top),
      d.top
    )
    expect(getPlace("d").top).toBeCloseTo(getPlace("b").top, 0)
    // Out of the grid, it keeps the size that the grid gave it.
    expect(seen[0]?.leaving?.width).toBeCloseTo(size.width, 0)
    expect(seen[0]?.leaving?.height).toBeCloseTo(size.height, 0)
  })

  test("one that is leaving does not move inside, without the lines that it shared", async () => {
    await openList(1280)
    const before = getParts()
    await remove("b")
    await nextFrame(0)
    expect(getParts()).toEqual(before)
  })

  test("two fast deletions go on from what is on the screen", async () => {
    await openList(360)
    await remove("a")
    await watchFrames(() => null, 4)
    const middle = getPlace("d").top
    await remove("b")
    const [first = Number.NaN] = await watchFrames(() => getPlace("d").top, 1)
    expect(Math.abs(first - middle)).toBeLessThan(1)
    await watchFrames(() => null)
    expect(getPlace("c").top).toBeCloseTo(0, 0)
    expect(document.querySelectorAll("li article")).toHaveLength(2)
  })

  test("Desfazer while it still leaves brings it back to its place", async () => {
    await openList(360)
    const before = IDS.map(getPlace)
    await remove("b")
    await watchFrames(() => null, 4)
    expect(findCard("b")).toBeDefined()
    press(undo)
    await expect.poll(() => findCard("b")?.closest("li")?.inert).toBe(false)
    await watchFrames(() => null)
    expect(IDS.map(getPlace)).toEqual(before)
    expect(getOpacity("b")).toBe(1)
    expect(getCard("b").closest("li")?.style.height).toBe("")
  })

  test("a copy fades in while the others make room", async () => {
    await openList(360)
    const from = getPlace("a")
    act("c", "Duplicar")
    await expect.poll(() => document.querySelectorAll("li article")).toHaveLength(5)
    const copy = document.querySelector("li article h2")?.id.replace("lunchbox-", "") ?? ""
    const seen = await watchFrames(() => ({ top: getPlace("a").top, opacity: getOpacity(copy) }))
    expectSlide(
      seen.map(({ top }) => top),
      from.top
    )
    expect(seen[0]?.opacity).toBeLessThan(0.5)
    expect(seen.at(-1)?.opacity).toBe(1)
  })

  test("nothing moves when the page opens, nor when the person searches", async () => {
    await openList(360)
    expect(IDS.map(getOpacity)).toEqual([1, 1, 1, 1])
    await page.getByRole("searchbox").fill("marmita")
    await expect.poll(() => document.querySelectorAll("li article")).toHaveLength(3)
    const seen = await watchFrames(() => [getPlace("b").top, getOpacity("b")].join(" "), 5)
    expect(new Set(seen)).toEqual(new Set(["0 1"]))
    await page.getByRole("searchbox").fill("")
    await expect.poll(() => document.querySelectorAll("li article")).toHaveLength(4)
    expect(new Set(await watchFrames(() => getOpacity("a"), 5))).toEqual(new Set([1]))
  })

  test("nothing slides for people who prefer less motion", async () => {
    await preferReducedMotion()
    await openList(360)
    await remove("a")
    const tops = await watchFrames(() => Math.round(getPlace("b").top))
    expect(new Set(tops)).toEqual(new Set([0]))
  })
})
