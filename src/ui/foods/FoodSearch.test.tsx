import { describe, expect, test } from "vitest"
import { page, userEvent } from "vitest/browser"
import type { Food } from "../../core/domain/food"
import { renderWithPorts } from "../renderWithPorts"
import {
  afterPaint,
  createSlow,
  expectEasyToTouch,
  expectEnoughContrast,
  expectTapArea,
  holdMotion,
  nextFrame,
  preferReducedMotion,
  watchFrames,
} from "../testing"
import { FoodSearch } from "./FoodSearch"

function createFood(name: string, food: Partial<Food> = {}): Food {
  return {
    id: `test:${name}`,
    name,
    aliases: [],
    group: "starch",
    swatch: "rice",
    hasCookedVersion: false,
    isCookingFat: false,
    per100g: { kcal: 128, protein: 2.5, carbs: 28.1, fat: 0.2, fiber: 1.6 },
    ...food,
  }
}

const WHITE = createFood("Arroz branco, cozido")
const BROWN = createFood("Arroz integral, cozido", {
  per100g: { kcal: 1124, protein: 2.64, carbs: 25.8, fat: 1, fiber: 2.7 },
})
const JAPANESE = createFood("Arroz japonês, cozido", {
  aliases: ["gohan"],
  per100g: { kcal: 130, protein: 2.4, carbs: 28.7, fat: 0.2, fiber: null },
})
const RICES = [WHITE, BROWN, JAPANESE]

const createRices = (count: number) =>
  Array.from({ length: count }, (_, index) => createFood(`Arroz número ${index + 1}`))

const NONE = "Nenhum alimento com esse nome. Tente outro jeito de escrever."
const FAILED = "Não deu pra carregar os alimentos."

const field = page.getByRole("searchbox", { name: "Buscar alimento" })
const title = page.getByRole("heading", { name: "Adicionar ao pote" })
const results = page.getByRole("listitem")
const tryAgain = page.getByRole("button", { name: "Tentar de novo" })
/** The name of the button goes on with the values. */
const getLine = (name: string) => page.getByRole("button", { name: new RegExp(`^${name}`) })
const getResult = (name: string) => results.filter({ hasText: name })

/** `PotBuilder.test.tsx` checks what the buttons do. */
const POT = { has: () => false, add: () => {}, show: () => {} }

const openSearch = (load: () => Promise<Food[]>) =>
  renderWithPorts(<FoodSearch pot={POT} />, { foodCatalog: { sources: [], load } })

async function searchIn(foods: Food[], text: string) {
  await openSearch(async () => foods)
  await field.fill(text)
}

/** The five values of an open result, as people read them. */
async function expectValues(name: string, values: Record<string, string>) {
  const result = getResult(name)
  expect(result.getByRole("term").all()).toHaveLength(5)
  const labels = result.getByRole("term").elements()
  const numbers = result.getByRole("definition").elements()
  const shown = labels.map((label, index) => [label.textContent, numbers[index]?.textContent])
  expect(Object.fromEntries(shown)).toEqual(values)
}

async function expectOpen(open: Food, closed: Food[]) {
  await expect.element(getLine(open.name)).toHaveAttribute("aria-expanded", "true")
  for (const { name } of closed) {
    await expect.element(getLine(name)).toHaveAttribute("aria-expanded", "false")
    expect(getResult(name).getByRole("term").all()).toHaveLength(0)
  }
}

describe("the results", () => {
  test("the first starts open with five values, and the others show four", async () => {
    await searchIn(RICES, "arroz")
    await expectOpen(WHITE, [BROWN, JAPANESE])
    await expectValues(WHITE.name, {
      kcal: "128",
      prot: "2,5",
      carbo: "28,1",
      gord: "0,2",
      fibra: "1,6",
    })
    await expect.element(getLine(WHITE.name)).toMatchTextContent("a cada 100 g")
    await expect
      .element(getLine(BROWN.name))
      .toHaveAccessibleName(/ 1124 kcal proteína 2,6 g carbo 25,8 g fibra 2,7 g$/)
    await expect.element(getLine(JAPANESE.name)).toHaveAccessibleName(/fibra sem dado$/)
    expectEasyToTouch(RICES.map(({ name }) => getLine(name)))
    await expectEnoughContrast()
  })

  test("the arrows of the closed lines are in the same place", async () => {
    const short = createFood("Arroz")
    await searchIn([WHITE, short, BROWN, JAPANESE], "arroz")
    await expect.element(getLine(JAPANESE.name)).toBeInTheDocument()
    const arrows = document.querySelectorAll("[aria-expanded=false] svg")
    expect(arrows).toHaveLength(3)
    const places = [...arrows].map((arrow) => arrow.getBoundingClientRect().left)
    expect(new Set(places).size).toBe(1)
  })

  test("a tap opens a line and closes the other, and a tap on the open one closes it", async () => {
    await searchIn(RICES, "arroz")
    await getLine(BROWN.name).click()
    await expectOpen(BROWN, [WHITE, JAPANESE])
    await expectValues(BROWN.name, {
      kcal: "1124",
      prot: "2,6",
      carbo: "25,8",
      gord: "1",
      fibra: "2,7",
    })

    await getLine(BROWN.name).click()
    await expect.element(getLine(BROWN.name)).toHaveAttribute("aria-expanded", "false")
    expect(page.getByRole("term").all()).toHaveLength(0)
  })

  test("Enter and Space open a line and keep the focus on it", async () => {
    await searchIn(RICES, "arroz")
    // Past the button that clears the field, and the two of the first line.
    for (let times = 0; times < 4; times++) await userEvent.tab()
    await expect.element(getLine(BROWN.name)).toHaveFocus()
    await userEvent.keyboard("{Enter}")
    await expectOpen(BROWN, [WHITE, JAPANESE])
    await expect.element(getLine(BROWN.name)).toHaveFocus()

    await userEvent.tab()
    await userEvent.tab()
    await userEvent.keyboard(" ")
    await expectOpen(JAPANESE, [WHITE, BROWN])
    await expect.element(getLine(JAPANESE.name)).toHaveFocus()
  })

  test("the tapped line stays under the finger in every frame, at the middle and the end", async () => {
    holdMotion()
    await searchIn(createRices(20), "arroz")
    await expect.element(getLine("Arroz número 20")).toBeInTheDocument()
    for (const [number, scroll] of [
      [9, () => scrollToLine(9)],
      [20, () => window.scrollTo(0, document.documentElement.scrollHeight)],
      // The open line is below this one, at the end of the page.
      [18, () => window.scrollTo(0, document.documentElement.scrollHeight)],
    ] as const) {
      scroll()
      await afterPaint()
      const { heights, shift } = await watchTap(getButton(number), 30)
      expect(shift).toBeLessThanOrEqual(1)
      expectGradual(heights)
    }
  })

  test("the last line stays under the finger when the page gets shorter", async () => {
    holdMotion()
    const tall = createFood(`Arroz ${"com um nome bem comprido ".repeat(8)}`)
    await searchIn([tall, ...createRices(19)], "arroz")
    await expect.element(getLine("Arroz número 19")).toBeInTheDocument()
    window.scrollTo(0, document.documentElement.scrollHeight)
    await afterPaint()
    expect((await watchTap(getButton(20), 30)).shift).toBeLessThanOrEqual(1)
  })

  test("fast taps redirect the movement, and only the last line ends open", async () => {
    holdMotion()
    await searchIn(createRices(20), "arroz")
    await expect.element(getLine("Arroz número 20")).toBeInTheDocument()
    scrollToLine(9)
    await afterPaint()
    for (const number of [9, 7, 10]) {
      const button = getButton(number)
      expect((await watchTap(button, 3)).shift).toBeLessThanOrEqual(1)
      expect(button.ariaExpanded).toBe("true")
      expect(results.getByRole("term").all()).toHaveLength(5)
    }
    const { shift } = await watchTap(getButton(8), 30)
    expect(shift).toBeLessThanOrEqual(1)
    expect(document.querySelectorAll("[aria-expanded=true]")).toHaveLength(1)
    // Nothing of the lines that were closing is left behind.
    expect(document.querySelectorAll("dl")).toHaveLength(1)
  })

  test("a tap in the middle of a movement goes on from what is on the screen", async () => {
    holdMotion()
    await searchIn(createRices(20), "arroz")
    await expect.element(getLine("Arroz número 20")).toBeInTheDocument()
    scrollToLine(9)
    await afterPaint()
    const button = getButton(9)
    const getNameLeft = () =>
      button.querySelector("[data-text]")?.getBoundingClientRect().left ?? Number.NaN
    // Opens, closes and opens again. From one end to the other, the name moves 12px.
    for (let tap = 0; tap < 3; tap++) {
      const left = getNameLeft()
      await watchTap(button, 1)
      expect(Math.abs(getNameLeft() - left)).toBeLessThan(0.5)
      await nextFrame(50)
      expect(Math.abs(getNameLeft() - left)).toBeGreaterThan(2)
    }
  })

  test("the first result of a search is open from the first frame", async () => {
    await searchIn(RICES, "arroz")
    const values = getResult(WHITE.name).getByRole("term").first()
    await expect.element(values).toBeInTheDocument()
    const line = values.element().closest("li")
    expect(line?.getAnimations({ subtree: true })).toEqual([])
    expect(line?.style.height).toBe("")
    expect(line?.querySelector("dl")?.style.opacity).toBe("1")
  })

  test("nothing moves for people who prefer less motion", async () => {
    await preferReducedMotion()
    holdMotion()
    await searchIn(createRices(20), "arroz")
    await expect.element(getLine("Arroz número 20")).toBeInTheDocument()
    scrollToLine(9)
    await afterPaint()
    const { heights, shift } = await watchTap(getButton(9), 10)
    expect(new Set(heights).size).toBe(1)
    expect(shift).toBeLessThanOrEqual(1)
  })

  test("typing again opens the first of the new results", async () => {
    await searchIn(RICES, "arroz")
    await getLine(BROWN.name).click()
    await field.fill("arroz co")
    await expectOpen(WHITE, [BROWN, JAPANESE])
  })

  test("a food found by another name shows that name, and one found by its own does not", async () => {
    await searchIn(RICES, "gohan")
    await expect.element(getLine(JAPANESE.name)).toMatchTextContent("Arroz japonês, cozido · gohan")
    await field.fill("japonês")
    await expect.element(getLine(JAPANESE.name)).not.toMatchTextContent("gohan")
  })

  test("fiber that nobody measured says so, and is not zero", async () => {
    await searchIn(RICES, "gohan")
    await expect.element(getLine(JAPANESE.name)).toBeVisible()
    await expectValues(JAPANESE.name, {
      kcal: "130",
      prot: "2,4",
      carbo: "28,7",
      gord: "0,2",
      fibra: "sem dado",
    })
    // On one line, or the chips of this food would be taller than the others.
    const [kcal, , , , fiber] = getResult(JAPANESE.name).getByRole("definition").elements()
    expect(fiber?.getBoundingClientRect().height).toBe(kcal?.getBoundingClientRect().height)
    await expectEnoughContrast()
  })
})

describe("the states of the search", () => {
  test("one letter shows nothing, and two show the results and how many they are", async () => {
    await searchIn(RICES, "a")
    await expect.element(page.getByRole("status")).toHaveTextContent("")
    expect(results.all()).toHaveLength(0)

    await field.fill("ar")
    await expect.element(page.getByRole("status")).toHaveTextContent("Alimentos encontrados: 3")
    expect(results.all()).toHaveLength(3)
  })

  test("more than 20 foods show the first 20 and say how many there are", async () => {
    await searchIn(createRices(45), "arroz")
    const more = page.getByText("Mostrando 20 de 45. Escreva mais pra achar o seu.")
    await expect.element(more).toBeVisible()
    expect(results.all()).toHaveLength(20)
    await expectEnoughContrast()
  })

  test("20 foods show no such line", async () => {
    await searchIn(createRices(20), "arroz")
    await expect.element(getLine("Arroz número 20")).toBeVisible()
    await expect.element(page.getByText(/^Mostrando/)).not.toBeInTheDocument()
  })

  test("a name that no food has says so", async () => {
    await searchIn(RICES, "pizza")
    await expect.element(page.getByRole("status")).toHaveTextContent(NONE)
    await expect.element(page.getByText(NONE)).toBeVisible()
    await expectEnoughContrast()
  })

  test("a slow download shows no results, and then those of the text already typed", async () => {
    const slow = createSlow<Food[]>()
    await openSearch(() => slow.promise)
    await field.fill("integral")
    await expect.element(page.getByText(NONE)).not.toBeInTheDocument()
    expect(results.all()).toHaveLength(0)

    slow.finish(RICES)
    await expect.element(getLine(BROWN.name)).toBeVisible()
    expect(results.all()).toHaveLength(1)
  })
})

test("a failed download says so before anything is typed, and can be tried again", async () => {
  const server = { works: false }
  await openSearch(async () => {
    if (!server.works) throw new Error("offline")
    return RICES
  })
  // The site tries once more by itself, after about a second.
  await expect.element(page.getByText(FAILED), { timeout: 5000 }).toBeVisible()
  await expectEnoughContrast()
  expectTapArea(tryAgain, 44)

  await field.fill("integral")
  await expect.element(page.getByText(FAILED)).toBeVisible()
  server.works = true
  await tryAgain.click()
  await expect.element(title).toHaveFocus()
  await expect.element(getLine(BROWN.name)).toBeVisible()
  await expect.element(page.getByText(FAILED)).not.toBeInTheDocument()
  await expect.element(field).toHaveValue("integral")
})

const getButton = (number: number) => {
  const button = document.querySelectorAll<HTMLElement>("li [aria-expanded]")[number - 1]
  if (!button) throw new Error(`There is no line ${number}`)
  return button
}

const scrollToLine = (number: number) =>
  window.scrollBy(0, getButton(number).getBoundingClientRect().top - 200)

/** The height of the line in each frame after a tap, and how far it went from the finger. Needs `holdMotion`. */
async function watchTap(button: HTMLElement, frames: number) {
  const { top } = button.getBoundingClientRect()
  button.click()
  const seen = await watchFrames(
    () => ({
      height: button.closest("li")?.getBoundingClientRect().height ?? 0,
      shift: Math.abs(button.getBoundingClientRect().top - top),
    }),
    frames
  )
  return {
    heights: seen.map(({ height }) => height),
    shift: Math.max(...seen.map(({ shift }) => shift)),
  }
}

function expectGradual(heights: number[]) {
  expect(new Set(heights).size).toBeGreaterThan(4)
  expect(heights).toEqual(heights.toSorted((a, b) => a - b))
}
