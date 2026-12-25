import { describe, expect, onTestFinished, test } from "vitest"
import { page, userEvent } from "vitest/browser"
import { DEFAULT_GOALS, type Goals } from "../../core/domain/goals"
import type { GoalsStore } from "../../core/ports/GoalsStore"
import { renderWithPorts } from "../renderWithPorts"
import { expectEasyToTouch, expectEnoughContrast } from "../testing"
import { GoalsPage } from "./GoalsPage"

const DAY_ERROR = "Digite um número maior que zero."
const MEAL_ERROR = "Digite zero ou um número maior."
const UNREADABLE = "Não deu pra ler suas metas salvas."
const NOTHING_TO_SUGGEST = "Coloque as calorias do almoço ou da janta pra ver a sugestão."

const SAVED: Goals = {
  ...DEFAULT_GOALS,
  dailyKcal: 2000,
  split: { kind: "typed", lunch: 700, dinner: 500 },
}

// The names of the meals are shorter on a phone.
const day = page.getByRole("textbox", { name: "Meta diária" })
const lunch = page.getByRole("textbox", { name: /almoço/i })
const dinner = page.getByRole("textbox", { name: /janta/i })
const rest = page.getByRole("textbox", { name: /café/i })
const save = page.getByRole("button", { name: "Salvar metas" })
const cancel = page.getByRole("button", { name: "Cancelar" })
const suggestSplit = page.getByRole("button", { name: "Usar divisão sugerida" })
const getSuggestion = (name: string) => page.getByRole("article", { name, exact: true })

function createStore(saved: Goals | null = null): GoalsStore {
  let goals = saved
  return {
    read: async () => goals,
    save: async (next) => {
      goals = next
    },
  }
}

/** A read or a save that ends only when the test says so. */
function createSlow<T>() {
  const listeners: ((value: T) => void)[] = []
  return {
    promise: new Promise<T>((resolve) => {
      listeners.push(resolve)
    }),
    finish: (value: T) => {
      for (const listener of listeners) listener(value)
    },
  }
}

async function openGoals(goalsStore: GoalsStore = createStore()) {
  await renderWithPorts(<GoalsPage />, { goalsStore })
  await expect.element(day).toBeVisible()
  return goalsStore
}

async function expectFields(values: { day?: string; lunch: string; dinner: string; rest: string }) {
  if (values.day !== undefined) await expect.element(day).toHaveValue(values.day)
  await expect.element(lunch).toHaveValue(values.lunch)
  await expect.element(dinner).toHaveValue(values.dinner)
  await expect.element(rest).toHaveValue(values.rest)
}

/** What the browser sends when the person comes back to the tab. The goals are read again. */
const returnToTab = () => window.dispatchEvent(new Event("visibilitychange"))

async function useNarrowPhone() {
  const { innerWidth, innerHeight } = window
  onTestFinished(() => page.viewport(innerWidth, innerHeight))
  // The page gets the width it has at 320px: the tests put 8px more on each side than the site does.
  await page.viewport(336, 640)
}

const getCardHeights = () =>
  [...document.querySelectorAll("section")].map((card) => card.getBoundingClientRect().height)

describe("the split", () => {
  test("starts with the suggestion for 2,100 kcal", async () => {
    await openGoals()
    await expectFields({ day: "2.100", lunch: "650", dinner: "650", rest: "800" })
    await expect.element(lunch).toHaveAccessibleDescription("kcal 31% do dia")
  })

  test("follows the day until a meal is typed, and again after the button", async () => {
    await openGoals()
    await day.fill("1600")
    await expectFields({ lunch: "500", dinner: "500", rest: "600" })

    await dinner.fill("0")
    await expect.element(getSuggestion("Almoço")).toBeVisible()
    await expect.element(getSuggestion("Janta")).not.toBeInTheDocument()
    await expectFields({ lunch: "500", dinner: "0", rest: "1.100" })

    await day.fill("2000")
    await expectFields({ lunch: "500", dinner: "0", rest: "1.500" })

    await suggestSplit.click()
    await expectFields({ lunch: "620", dinner: "0", rest: "1.380" })
  })

  test("an empty dinner becomes 0 when the person leaves it", async () => {
    await openGoals()
    await dinner.fill("")
    await expect.element(rest).toHaveValue("1.450")
    await expect.element(dinner).toHaveValue("")
    await userEvent.tab()
    await expect.element(dinner).toHaveValue("0")
  })

  test("a number gets the format of the language when the person leaves it", async () => {
    await openGoals()
    await day.fill("2350,4")
    await userEvent.tab()
    await expect.element(day).toHaveValue("2.350")
  })

  test("with both meals at 0 it says what to do, and the button fills both", async () => {
    await openGoals()
    await lunch.fill("0")
    await dinner.fill("0")
    await expect.element(page.getByText(NOTHING_TO_SUGGEST)).toBeVisible()
    await expect.element(rest).toHaveValue("2.100")

    await suggestSplit.click()
    await expectFields({ lunch: "650", dinner: "650", rest: "800" })
    await expect.element(page.getByText(NOTHING_TO_SUGGEST)).not.toBeInTheDocument()
  })

  test("typing in lunch while the day is empty keeps the number that dinner had", async () => {
    await openGoals()
    await day.fill("")
    await expectFields({ lunch: "", dinner: "", rest: "–" })
    await expect.element(lunch).toHaveAttribute("placeholder", "–")

    await lunch.fill("700")
    await expect.element(dinner).toHaveValue("650")
    await day.fill("2000")
    await expectFields({ lunch: "700", dinner: "650", rest: "650" })
  })

  test("meals over the day are a notice, and can be saved", async () => {
    const store = await openGoals()
    await lunch.fill("1300")
    await dinner.fill("1000")
    await expect
      .element(page.getByText("Almoço e janta somam 2.300 kcal, 200 a mais que a meta."))
      .toBeVisible()
    await expect.element(rest).toHaveValue("0")

    await dinner.fill("0")
    await lunch.fill("2200")
    await expect
      .element(page.getByText("O almoço tem 2.200 kcal, 100 a mais que a meta."))
      .toBeVisible()
    await lunch.fill("0")
    await dinner.fill("2300")
    await expect
      .element(page.getByText("A janta tem 2.300 kcal, 200 a mais que a meta."))
      .toBeVisible()

    await save.click()
    await expect.element(page.getByRole("button", { name: "Metas salvas" })).toBeVisible()
    expect(await store.read()).toMatchObject({ split: { kind: "typed", lunch: 0, dinner: 2300 } })
  })
})

describe("the suggestions", () => {
  test("equal meals share one card on a phone and have one each on a computer", async () => {
    await openGoals()
    const isPhone = window.innerWidth < 640
    const names = isPhone ? ["Almoço e janta"] : ["Almoço", "Janta"]
    expect(page.getByRole("article").all()).toHaveLength(names.length)

    for (const name of names) {
      const card = getSuggestion(name)
      for (const text of ["≈ 49 g", "≈ 73 g", "≈ 18 g", "≈ 9 g"]) {
        await expect.element(card.getByText(text, { exact: true })).toBeVisible()
      }
      await expect.element(card).toMatchTextContent(isPhone ? "650 kcal cada" : "650 kcal")
    }
  })

  test("different meals have one card each at every size", async () => {
    await openGoals(createStore(SAVED))
    await expect.element(getSuggestion("Almoço")).toMatchTextContent("700 kcal")
    await expect.element(getSuggestion("Janta")).toMatchTextContent("500 kcal")
    expect(page.getByRole("article").all()).toHaveLength(2)
  })

  test("without a valid day, a typed meal keeps its calories and loses its grams", async () => {
    await openGoals(createStore(SAVED))
    await day.fill("")
    const card = getSuggestion("Almoço")
    await expect.element(card).toMatchTextContent("700 kcal")
    await expect.element(card).not.toMatchTextContent("≈")
    expect(card.getByText("–", { exact: true }).all()).toHaveLength(4)
  })
})

describe("saving", () => {
  test("an empty daily goal is not saved", async () => {
    const store = await openGoals()
    await day.fill("")
    await expect.element(page.getByText(DAY_ERROR)).not.toBeInTheDocument()

    await save.click()
    await expect.element(page.getByText(DAY_ERROR)).toBeVisible()
    await expect.element(day).toHaveAttribute("aria-invalid", "true")
    await expect.element(day).toHaveFocus()
    await expect.element(rest).toHaveValue("–")
    expect(await store.read()).toBeNull()

    await day.fill("2")
    await expect.element(page.getByText(DAY_ERROR)).not.toBeInTheDocument()
  })

  for (const text of ["0", "0,4", "-5", "abc"]) {
    test(`"${text}" is not a daily goal`, async () => {
      await openGoals()
      await day.fill(text)
      await userEvent.tab()
      await expect.element(page.getByText(DAY_ERROR)).toBeVisible()
    })
  }

  test("a negative lunch has its own message and takes the focus", async () => {
    const store = await openGoals()
    await lunch.fill("-0,2")
    await userEvent.keyboard("{Enter}")
    await expect.element(page.getByText(MEAL_ERROR)).toBeVisible()
    await expect.element(lunch).toHaveFocus()
    await expect.element(rest).toHaveValue("–")
    expect(await store.read()).toBeNull()
  })

  test("the saved goals stay on the screen, and the button says so for a moment", async () => {
    const store = await openGoals()
    await day.fill("2000")
    await lunch.fill("700")
    await userEvent.keyboard("{Enter}")

    const saved = page.getByRole("button", { name: "Metas salvas" })
    await expect.element(saved).toBeVisible()
    await expect.element(page.getByRole("status")).toHaveTextContent("Metas salvas")
    await expect.element(cancel).toBeDisabled()
    await expect.element(day).toHaveValue("2.000")
    expect(await store.read()).toEqual({
      ...DEFAULT_GOALS,
      dailyKcal: 2000,
      split: { kind: "typed", lunch: 700, dinner: 620 },
    })
    await expect.element(save, { timeout: 4000 }).toBeVisible()
  })

  test("an edit takes the confirmation away at once", async () => {
    await openGoals()
    await save.click()
    await expect.element(page.getByRole("button", { name: "Metas salvas" })).toBeVisible()
    await day.fill("1900")
    await expect.element(save, { timeout: 500 }).toBeVisible()
  })

  test("a failed save shows an error and keeps what was typed", async () => {
    await openGoals({ ...createStore(), save: () => Promise.reject(new Error("full")) })
    await day.fill("1800")
    await save.click()
    await expect
      .element(page.getByRole("alert"))
      .toMatchTextContent("Não deu pra salvar. Tenta de novo.")
    await expect.element(day).toHaveValue("1.800")
    await expect.element(cancel).toBeEnabled()
  })

  test("what is typed while the goals are being saved stays, and is not called saved", async () => {
    const saving = createSlow<void>()
    await openGoals({ ...createStore(), save: () => saving.promise })
    await day.fill("2000")
    await userEvent.keyboard("{Enter}")
    await day.fill("1900")
    saving.finish()

    // Long enough for the save to end and a wrong confirmation to show.
    await new Promise((resolve) => setTimeout(resolve, 200))
    await expect.element(save, { timeout: 500 }).toBeVisible()
    await expect.element(day).toHaveValue("1900")
    await cancel.click()
    await expect.element(day).toHaveValue("2.000")
  })

  test("cancel goes back to the saved goals", async () => {
    await openGoals(createStore(SAVED))
    await expect.element(cancel).toBeDisabled()
    await day.fill("1500")
    await lunch.fill("")
    await cancel.click()
    await expectFields({ day: "2.000", lunch: "700", dinner: "500", rest: "800" })
    await expect.element(cancel).toBeDisabled()
  })

  test("leaving a field without typing changes nothing", async () => {
    await openGoals()
    await day.click()
    await userEvent.tab()
    await userEvent.tab()
    await expect.element(cancel).toBeDisabled()
  })
})

describe("reading", () => {
  test("a slow read shows no field and no default number", async () => {
    const reading = createSlow<Goals>()
    await renderWithPorts(<GoalsPage />, {
      goalsStore: { ...createStore(), read: () => reading.promise },
    })
    await expect.element(page.getByText("Meta diária")).toBeVisible()
    await expect.element(page.getByText("Sugestão por marmita")).toBeVisible()
    await expect.element(page.getByRole("textbox")).not.toBeInTheDocument()
    await expect.element(page.getByRole("button")).not.toBeInTheDocument()
    await expect.element(page.getByText("2.100")).not.toBeInTheDocument()
    await expectEnoughContrast()

    reading.finish(SAVED)
    await expectFields({ day: "2.000", lunch: "700", dinner: "500", rest: "800" })
  })

  for (const size of ["this size", "the narrowest phone"]) {
    test(`the cards keep their height when the goals arrive, on ${size}`, async () => {
      if (size === "the narrowest phone") await useNarrowPhone()
      const reading = createSlow<Goals>()
      await renderWithPorts(<GoalsPage />, {
        goalsStore: { ...createStore(), read: () => reading.promise },
      })
      await expect.element(page.getByText("Meta diária")).toBeVisible()
      const heights = getCardHeights()
      expect(heights).toHaveLength(2)

      reading.finish(DEFAULT_GOALS)
      await expect.element(day).toBeVisible()
      expect(getCardHeights()).toEqual(heights)
    })
  }

  test("goals saved in another tab reach an untouched form and leave an edited one alone", async () => {
    const store = createStore(SAVED)
    await openGoals(store)
    await store.save({ ...SAVED, dailyKcal: 1700 })
    returnToTab()
    await expect.element(day).toHaveValue("1.700")

    await day.fill("1500")
    await store.save({ ...SAVED, dailyKcal: 1800 })
    returnToTab()
    await expect.element(day).toHaveValue("1500")
    await cancel.click()
    await expect.element(day).toHaveValue("1.800")
  })

  test("goals that cannot be read show a notice until the person saves", async () => {
    await openGoals({ ...createStore(), read: () => Promise.reject(new Error("damaged")) })
    await expect.element(page.getByText(UNREADABLE)).toBeVisible()
    await expect.element(day).toHaveValue("2.100")
    await save.click()
    await expect.element(page.getByText(UNREADABLE)).not.toBeInTheDocument()
  })

  test("reading unreadable goals again does not take the form away", async () => {
    let reads = 0
    await openGoals({
      ...createStore(),
      read: () => {
        reads += 1
        return reads === 1 ? Promise.reject(new Error("damaged")) : new Promise(() => {})
      },
    })
    await day.fill("1800")
    returnToTab()
    await expect.poll(() => reads).toBe(2)
    await expect.element(day).toHaveFocus()
    await expect.element(page.getByText(UNREADABLE)).toBeVisible()
  })
})

describe("on the narrowest phone", () => {
  test("the error of the day does not move the save button away from the click", async () => {
    await useNarrowPhone()
    await openGoals()
    await day.fill("")
    const { top } = save.element().getBoundingClientRect()
    await userEvent.tab()
    await expect.element(page.getByText(DAY_ERROR)).toBeVisible()
    expect(save.element().getBoundingClientRect().top).toBe(top)
  })

  test("a day of five digits stays inside the page", async () => {
    await useNarrowPhone()
    await openGoals()
    await day.fill("12000")
    await userEvent.tab()
    await expect.element(day).toHaveValue("12.000")
    expect(day.element().scrollWidth).toBeLessThanOrEqual(day.element().clientWidth)
    const { right } = save.element().getBoundingClientRect()
    for (const card of document.querySelectorAll("section")) {
      expect(card.getBoundingClientRect().right).toBeLessThanOrEqual(right)
    }
  })
})

describe("accessibility", () => {
  test("everything is big enough to touch", async () => {
    await openGoals()
    expectEasyToTouch([...page.getByRole("textbox").all(), ...page.getByRole("button").all()])
  })

  test("the texts have enough contrast", async () => {
    await openGoals()
    await expectEnoughContrast()
  })

  test("the texts have enough contrast with errors and notices", async () => {
    await openGoals({ ...createStore(), read: () => Promise.reject(new Error("damaged")) })
    await lunch.fill("3000")
    await expect.element(page.getByText(/^Almoço e janta somam/)).toBeVisible()
    await expectEnoughContrast()

    await day.fill("")
    await lunch.fill("-1")
    await save.click()
    await expect.element(page.getByText(DAY_ERROR)).toBeVisible()
    await expect.element(page.getByText(MEAL_ERROR)).toBeVisible()
    await expectEnoughContrast()
  })
})
