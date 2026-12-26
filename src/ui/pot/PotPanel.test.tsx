import { describe, expect, onTestFinished, test } from "vitest"
import { page } from "vitest/browser"
import type { Food } from "../../core/domain/food"
import type { SavedPot } from "../../core/domain/potEditor"
import { createSlow, expectEasyToTouch, expectEnoughContrast, returnToTab } from "../testing"
import {
  add,
  createSaved,
  createStore,
  getGrams,
  getMore,
  getRemove,
  kcal,
  list,
  openBuilder,
  search,
  type,
  undo,
} from "./testBuilder"
import { BEANS, BROCCOLI, CARROT, CHICKEN, RICE } from "./testFoods"

const EMPTY = "Seu pote está vazio. Busque um alimento pra começar."
const HINT = "Quanto maior o espaço, mais aquele alimento pesa no pote."

const panel = page.getByRole("region", { name: "Seu pote de hoje" })
const title = panel.getByRole("heading", { level: 1 })
const close = panel.getByRole("button", { name: "Fechar" })
const hint = panel.getByText(HINT)

const getCard = () => page.elementLocator(close.element().parentElement ?? document.body)

const findBlock = ({ id }: Food) => document.querySelector<HTMLElement>(`[data-block="${id}"]`)

function getBlock(food: Food) {
  const block = findBlock(food)
  if (!block) throw new Error(`${food.id} has no block`)
  return block
}

/** The names of the foods with a block, in the order of the list. */
const getBlocks = () =>
  [...document.querySelectorAll("[data-block]")].map((block) => block.getAttribute("data-block"))

const expectBlocks = (...foods: Food[]) =>
  expect.poll(() => getBlocks()).toEqual(foods.map(({ id }) => id))

const openPot = (saved: SavedPot) => openBuilder({ potDraftStore: createStore(saved) })

async function resize(width: number, height = 800) {
  const { innerWidth, innerHeight } = window
  onTestFinished(() => page.viewport(innerWidth, innerHeight))
  await page.viewport(width, height)
}

/** The area where the blocks are, which has no gap at its border. */
function getArea() {
  const boxes = [...document.querySelectorAll("[data-block]")].map((block) =>
    block.getBoundingClientRect()
  )
  const left = Math.min(...boxes.map((box) => box.left))
  const top = Math.min(...boxes.map((box) => box.top))
  return {
    left,
    top,
    width: Math.max(...boxes.map((box) => box.right)) - left,
    height: Math.max(...boxes.map((box) => box.bottom)) - top,
  }
}

/** The texts of a block that can be seen, without the part that was cut. */
function readLabel(food: Food) {
  const block = getBlock(food)
  const { bottom } = block.getBoundingClientRect()
  return [...block.querySelectorAll("[data-label] span, [data-label] p")]
    .filter((part) => part.childElementCount === 0)
    .filter((part) => {
      const box = part.getBoundingClientRect()
      const line = part.parentElement?.getBoundingClientRect() ?? box
      return box.width > 0 && box.bottom <= bottom && box.top < line.bottom - 1
    })
    .map((part) => part.textContent)
    .join("|")
}

test("the drawing follows the pot", async () => {
  await openBuilder()
  await expect.element(panel.getByText(EMPTY)).toBeVisible()
  await expect.element(page.getByText("Peso do pote:")).not.toBeInTheDocument()
  await expect.element(hint).not.toBeInTheDocument()

  await add(CHICKEN, RICE, BEANS)
  await expect.element(panel.getByText("Peso do pote: 547 g")).toBeVisible()
  await expect.element(panel.getByText(EMPTY)).not.toBeInTheDocument()
  await expect.element(hint).toBeVisible()
  await expectBlocks(BEANS, RICE, CHICKEN)
  await expect
    .poll(() => getBlock(RICE).getBoundingClientRect().width / getArea().width)
    .toBeCloseTo(282 / 547, 1)
  // The blocks can still be moving to their places here.
  await expect
    .poll(() => getBlock(RICE).getBoundingClientRect().left - getArea().left)
    .toBeCloseTo(0, 0)
  await expect
    .poll(() => getBlock(RICE).getBoundingClientRect().height - getArea().height)
    .toBeCloseTo(0, 0)
  expect(readLabel(RICE)).toBe("Arroz branco, cozido|282 g| · 361 kcal")

  await type(getGrams(CHICKEN), "900")
  await expectBlocks(CHICKEN)
  await expect.element(list.getByRole("listitem")).toHaveLength(3)
  await expect.element(panel.getByText("Peso do pote: 409 g")).toBeVisible()
  await undo.click()
  await expectBlocks(BEANS, RICE, CHICKEN)
})

/** From the title, because adding a food can scroll the page. */
const getKcalTop = () =>
  kcal.element().getBoundingClientRect().top - title.element().getBoundingClientRect().top

test("the first food and the last one move nothing below the panel", async () => {
  await resize(390)
  await openBuilder()
  await expect.element(kcal).toBeVisible()
  const place = getKcalTop()
  await add(RICE)
  await expect.element(hint).toBeVisible()
  expect(getKcalTop()).toBe(place)
  await getRemove(RICE).click()
  await expect.element(panel.getByText(EMPTY)).toBeVisible()
  expect(getKcalTop()).toBe(place)
})

/** The space of the panel below the tray, where the hint and the card go. */
function getSpaceBelowTray() {
  const tray = panel.element().querySelector(".shadow-pot")
  if (!tray) throw new Error("There is no tray")
  return panel.element().getBoundingClientRect().bottom - tray.getBoundingClientRect().bottom
}

test("the empty tray takes the place of the hint and of the card", async () => {
  await openPot(createSaved([[RICE, 508]]))
  await expect.element(hint).toBeVisible()
  const withHint = getSpaceBelowTray()
  await getRemove(RICE).click()
  await expect.poll(getSpaceBelowTray).toBeCloseTo(withHint - 76, 0)
  await undo.click()
  await expect.poll(getSpaceBelowTray).toBeCloseTo(withHint, 0)
})

test("a pot of foods at 0 g is an empty tray", async () => {
  const saved = createSaved([[RICE, 0]])
  await openPot({ ...saved, foods: saved.foods.map((food) => ({ ...food, locked: true })) })
  await expect.element(getGrams(RICE)).toHaveValue("0")
  await expect.element(panel.getByText(EMPTY)).toBeVisible()
  await expect.element(hint).not.toBeInTheDocument()
})

test("a slow pot never shows as empty, and then appears", async () => {
  const reading = createSlow<SavedPot | null>()
  await openBuilder({ potDraftStore: { ...createStore(), read: () => reading.promise } })
  await expect.element(title).toBeVisible()
  await expect.element(panel.getByText(EMPTY)).not.toBeVisible()
  await expectEnoughContrast()
  reading.finish(createSaved([[RICE, 508]]))
  await expectBlocks(RICE)
})

describe("tapping a block", () => {
  const saved = createSaved([
    [BEANS, 158],
    [RICE, 282],
    [CHICKEN, 107],
  ])

  test("explains it in the place of the hint, until the X or another tap on it", async () => {
    await openPot(saved)
    await expect.element(hint).toBeVisible()
    getBlock(BEANS).click()
    await expect.element(close).toBeVisible()
    await expect.element(hint).not.toBeInTheDocument()
    await expect.element(getCard()).toHaveTextContent("Feijão carioca, cozido158 g · 120 kcal")
    expectEasyToTouch([close])
    await expectEnoughContrast()

    getBlock(RICE).click()
    await expect.element(getCard()).toHaveTextContent("Arroz branco, cozido282 g · 361 kcal")
    await getMore(RICE).click()
    await expect.element(getCard()).toMatchTextContent("287 g · 367 kcal")

    await close.click()
    await expect.element(hint).toBeVisible()
    await expect.element(title).toHaveFocus()
    getBlock(RICE).click()
    await expect.element(close).toBeVisible()
    getBlock(RICE).click()
    await expect.element(hint).toBeVisible()
  })

  test("marks only that block", async () => {
    await openPot(saved)
    await expect.element(hint).toBeVisible()
    getBlock(RICE).click()
    await expect.poll(() => getComputedStyle(getBlock(RICE)).outlineStyle).toBe("solid")
    expect(getComputedStyle(getBlock(BEANS)).outlineStyle).toBe("none")
  })

  for (const [reason, act] of [
    ["leaves", () => getRemove(BEANS).click()],
    ["goes to 0 g", () => type(getGrams(BEANS), "0")],
  ] as const) {
    test(`the card closes when the food ${reason}, and stays closed when it comes back`, async () => {
      await openPot(saved)
      await expect.element(hint).toBeVisible()
      getBlock(BEANS).click()
      await expect.element(close).toBeVisible()
      await act()
      await expect.element(hint).toBeVisible()
      await undo.click()
      await expectBlocks(BEANS, RICE, CHICKEN)
      await expect.element(hint).toBeVisible()
    })
  }

  test("moves nothing below", async () => {
    await resize(390)
    await openPot(saved)
    await expect.element(hint).toBeVisible()
    const { top } = kcal.element().getBoundingClientRect()
    getBlock(BEANS).click()
    await expect.element(close).toBeVisible()
    expect(kcal.element().getBoundingClientRect().top).toBe(top)
  })
})

describe("the size of a block", () => {
  const LIGHT = createSaved([
    [CARROT, 5],
    [RICE, 400],
    [CHICKEN, 350],
    [BEANS, 250],
  ])

  test("a very light food can be seen and tapped", async () => {
    await resize(320)
    await openPot(LIGHT)
    await expectBlocks(CARROT, RICE, CHICKEN, BEANS)
    const { left, top, width, height } = getBlock(CARROT).getBoundingClientRect()
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(10)
    expect(readLabel(CARROT)).toBe("")
    const middle = { x: left + width / 2, y: top + height / 2 }
    // The four corners of 44 by 44 pixels, less one for the rounding.
    for (const [x, y] of [
      [-21, -21],
      [21, -21],
      [-21, 21],
      [21, 21],
    ] as const) {
      expect(document.elementFromPoint(middle.x + x, middle.y + y)).toBe(getBlock(CARROT))
    }
    getBlock(CARROT).click()
    await expect.element(close).toBeVisible()
    await expect.element(getCard()).toHaveTextContent("Cenoura, cozida5 g · 2 kcal")
  })

  test("a narrow block shows whole numbers or none", async () => {
    // The page has 16px at each side, and here there are 24px. So this is a phone of 390px.
    await resize(406)
    await openPot(
      createSaved([
        [RICE, 195],
        [CHICKEN, 130],
        [BEANS, 105],
        [BROCCOLI, 60],
        [CARROT, 25],
      ])
    )
    await expectBlocks(RICE, CHICKEN, BEANS, BROCCOLI, CARROT)
    expect(readLabel(RICE)).toBe("Arroz branco, cozido|195 g| · 250 kcal")
    expect(readLabel(CARROT)).toBe("Cenoura, cozida|25 g")
  })

  test("a narrow and tall block shows the calories in a second line, without the dot", async () => {
    await resize(406)
    await openPot(
      createSaved([
        [RICE, 219],
        [BEANS, 121],
        [CHICKEN, 90],
        [BROCCOLI, 80],
        [CARROT, 80],
      ])
    )
    await expectBlocks(RICE, BEANS, CHICKEN, BROCCOLI, CARROT)
    const [grams, kcals] = getBlock(RICE).querySelectorAll("[data-label] span > span > span")
    if (!grams || !kcals) throw new Error("There are grams and calories")
    expect(readLabel(RICE)).toBe("Arroz branco, cozido|219 g| · 280 kcal")
    expect(kcals.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      grams.getBoundingClientRect().bottom - 1
    )
    const label = getBlock(RICE).querySelector("[data-label] p")?.getBoundingClientRect()
    // The dot starts before the edge that cuts it, and the number starts where the name does.
    const text = document.createRange()
    const node = kcals.firstChild
    if (!node) throw new Error("There is no text")
    text.setStart(node, 0)
    text.setEnd(node, 3)
    expect(text.getBoundingClientRect().right).toBeCloseTo(label?.left ?? Number.NaN, 0)
  })

  for (const width of [320, 390, 700, 1024]) {
    test(`the page has no sideways scroll at ${width}px`, async () => {
      await resize(width)
      await openPot(LIGHT)
      await expectBlocks(CARROT, RICE, CHICKEN, BEANS)
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width)
      getBlock(CHICKEN).click()
      await expect.element(close).toBeVisible()
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width)
      await expectEnoughContrast()
    })
  }
})

test("a pot from another page closes the card", async () => {
  const store = createStore(createSaved([[RICE, 508]]))
  await openBuilder({ potDraftStore: store })
  await expectBlocks(RICE)
  getBlock(RICE).click()
  await expect.element(close).toBeVisible()
  await store.save(
    createSaved([
      [RICE, 353],
      [CHICKEN, 125],
    ])
  )
  returnToTab()
  await expectBlocks(RICE, CHICKEN)
  await expect.element(hint).toBeVisible()
  await expect.element(search).toBeVisible()
})
