import { describe, expect, onTestFinished, test } from "vitest"
import { page, userEvent } from "vitest/browser"
import { DEFAULT_GOALS, type Goals } from "../../core/domain/goals"
import type { GoalsStore } from "../../core/ports/GoalsStore"
import { renderWithPorts } from "../renderWithPorts"
import { expectEasyToTouch, expectEnoughContrast } from "../testing"
import { GoalsPage } from "./GoalsPage"

const DAY_ERROR = "Digite um número maior que zero."
const AMOUNT_ERROR = "Digite zero ou um número maior."
const UNREADABLE = "Não deu pra ler suas metas salvas."
const NOTHING_TO_SUGGEST = "Coloque as calorias do almoço ou da janta pra ver a sugestão."

const SAVED: Goals = {
  ...DEFAULT_GOALS,
  dailyKcal: 2000,
  split: { kind: "typed", lunch: 700, dinner: 500 },
}

const TYPED_MACROS = { kind: "typed", protein: 160, carbs: 240, fat: 60 } as const
const OVER_BY_40 = "Seus macros somam 2.140 kcal, 40 a mais que a meta."
const RECOMMENDATION = /^Recomendado: 14 g de fibra a cada 1\.000 kcal\./
const SOURCE = "https://www.scielo.br/j/abem/a/PZdwfM5xZKG8BmB9YH59crf/?lang=pt"
const PRESETS = ["Equilibrado", "Mais proteína", "Menos carbo"]

// The names of the meals are shorter on a phone.
const day = page.getByRole("textbox", { name: "Meta diária" })
const lunch = page.getByRole("textbox", { name: /almoço/i })
const dinner = page.getByRole("textbox", { name: /janta/i })
const rest = page.getByRole("textbox", { name: /café/i })
// Exact, because the suggestions have the same names in lower case.
const protein = page.getByRole("textbox", { name: "Proteína", exact: true })
const carbs = page.getByRole("textbox", { name: "Carboidrato", exact: true })
const fat = page.getByRole("textbox", { name: "Gordura", exact: true })
const fiber = page.getByRole("textbox", { name: "Fibras pelo menos", exact: true })
const macrosTitle = page.getByRole("heading", { name: "Macros do dia" })
const gapNotice = page.getByText(/^Seus macros somam/)
const adjust = page.getByRole("button", { name: /^Ajustar pra/ })
const source = page.getByRole("link", { name: "Ver a fonte (abre em outra aba)", exact: true })
const save = page.getByRole("button", { name: "Salvar metas" })
const cancel = page.getByRole("button", { name: "Cancelar" })
const suggestSplit = page.getByRole("button", { name: "Usar divisão sugerida" })
const getPreset = (name: string) => page.getByRole("radio", { name, exact: true })
/** The label is what the person touches: the radio itself is hidden. */
const choosePreset = (name: string) => page.getByText(name, { exact: true }).click()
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

async function expectMacros(values: { protein: string; carbs: string; fat: string }) {
  await expect.element(protein).toHaveValue(values.protein)
  await expect.element(carbs).toHaveValue(values.carbs)
  await expect.element(fat).toHaveValue(values.fat)
}

async function typeMacros(values: { protein: string; carbs: string; fat: string }) {
  await protein.fill(values.protein)
  await carbs.fill(values.carbs)
  await fat.fill(values.fat)
}

async function expectNoPreset() {
  for (const name of PRESETS) await expect.element(getPreset(name)).not.toBeChecked()
}

/** What the browser sends when the person comes back to the tab. The goals are read again. */
const returnToTab = () => window.dispatchEvent(new Event("visibilitychange"))

async function useNarrowPhone() {
  const { innerWidth, innerHeight } = window
  onTestFinished(() => page.viewport(innerWidth, innerHeight))
  // The page gets the width it has at 320px: the tests put 8px more on each side than the site does.
  await page.viewport(336, 640)
}

/** From the top of the page and not of the window: moving the focus to another field can scroll. */
const getSaveTop = () => save.element().getBoundingClientRect().top + window.scrollY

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

  test("passing through a meal at 0 does not stop the other from following the day", async () => {
    await openGoals(createStore({ ...DEFAULT_GOALS, split: { kind: "suggested", meals: "lunch" } }))
    await day.fill("2000")
    await dinner.click()
    await userEvent.tab()
    await day.fill("1600")
    await expectFields({ lunch: "500", dinner: "0", rest: "1.100" })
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

describe("the macros", () => {
  for (const [name, preset, grams] of [
    ["Equilibrado", "balanced", { protein: "158", carbs: "236", fat: "58" }],
    ["Mais proteína", "moreProtein", { protein: "210", carbs: "184", fat: "58" }],
    ["Menos carbo", "fewerCarbs", { protein: "184", carbs: "131", fat: "93" }],
  ] as const) {
    test(`"${name}" fills its grams and is saved as an option`, async () => {
      const store = await openGoals(createStore({ ...DEFAULT_GOALS, macros: TYPED_MACROS }))
      await choosePreset(name)
      await expect.element(getPreset(name)).toBeChecked()
      await expectMacros(grams)
      await expect.element(gapNotice).not.toBeInTheDocument()

      await save.click()
      await expect.element(page.getByRole("button", { name: "Metas salvas" })).toBeVisible()
      expect(await store.read()).toEqual({ ...DEFAULT_GOALS, macros: { kind: "preset", preset } })
    })
  }

  test("each macro says its calories and its share of the three", async () => {
    await openGoals(createStore({ ...DEFAULT_GOALS, macros: TYPED_MACROS }))
    await expect.element(protein).toHaveAccessibleDescription(/640 kcal.*30%$/)
    await expect.element(carbs).toHaveAccessibleDescription(/960 kcal.*45%$/)
    await expect.element(fat).toHaveAccessibleDescription(/540 kcal.*25%$/)
  })

  test("typed macros over the goal show a notice, and its button fits them to the goal", async () => {
    await openGoals()
    await expect.element(getPreset("Equilibrado")).toBeChecked()
    await typeMacros({ protein: "160", carbs: "240", fat: "60" })
    await expectNoPreset()
    await expect.element(page.getByText(OVER_BY_40)).toBeVisible()

    await page.getByRole("button", { name: "Ajustar pra 2.100" }).click()
    await expectMacros({ protein: "157", carbs: "236", fat: "59" })
    await expect.element(gapNotice).not.toBeInTheDocument()
    await expectNoPreset()
    await expect.element(macrosTitle).toHaveFocus()
  })

  test("the suggestions follow the macros, and an empty one empties only its own grams", async () => {
    await openGoals()
    await dinner.fill("0")
    await typeMacros({ protein: "160", carbs: "240", fat: "60" })
    const card = getSuggestion("Almoço")
    for (const text of ["≈ 50 g", "≈ 74 g", "≈ 19 g"]) {
      await expect.element(card.getByText(text, { exact: true })).toBeVisible()
    }

    await protein.fill("")
    await userEvent.tab()
    await expect.element(page.getByText(AMOUNT_ERROR)).toBeVisible()
    await expect.element(protein).toHaveAccessibleDescription(/Digite zero/)
    expect(card.getByText("–", { exact: true }).all()).toHaveLength(1)
    for (const text of ["≈ 74 g", "≈ 19 g", "≈ 9 g"]) {
      await expect.element(card.getByText(text, { exact: true })).toBeVisible()
    }
    await expect.element(card).toMatchTextContent("650 kcal")
    await expectFields({ day: "2.100", lunch: "650", dinner: "0", rest: "1.450" })
    await expect.element(lunch).toHaveAccessibleDescription("kcal 31% do dia")
    // The bar of the day.
    await expect.element(page.getByText("Almoço · 650")).toBeInTheDocument()
    await expect.element(gapNotice).not.toBeInTheDocument()
    await expect.element(carbs).toHaveAccessibleDescription(/960 kcal.*–%$/)
  })

  test("an invalid dinner leaves the suggestion for lunch alone", async () => {
    await openGoals()
    await dinner.fill("-1")
    await expect.element(getSuggestion("Almoço")).toMatchTextContent("≈ 49 g")
    await expect.element(getSuggestion("Janta")).not.toMatchTextContent("≈")
  })

  test("an option follows the day, and typed grams stay and show how far they are", async () => {
    await openGoals()
    await day.fill("2000")
    await expectMacros({ protein: "150", carbs: "225", fat: "56" })
    await expect.element(gapNotice).not.toBeInTheDocument()

    await protein.fill("151")
    await day.fill("2200")
    await expectMacros({ protein: "151", carbs: "225", fat: "56" })
    await expect
      .element(page.getByText("Seus macros somam 2.008 kcal, 192 a menos que a meta."))
      .toBeVisible()
  })

  test("three macros at 0 show the notice with nothing to adjust, and can be saved", async () => {
    const store = await openGoals()
    await typeMacros({ protein: "0", carbs: "0", fat: "0" })
    await expect
      .element(page.getByText("Seus macros somam 0 kcal, 2.100 a menos que a meta."))
      .toBeVisible()
    await expect.element(adjust).not.toBeInTheDocument()
    await expect.element(fat).toHaveAccessibleDescription(/0 kcal.*0%$/)

    await save.click()
    await expect.element(page.getByRole("button", { name: "Metas salvas" })).toBeVisible()
    expect(await store.read()).toMatchObject({
      macros: { kind: "typed", protein: 0, carbs: 0, fat: 0 },
    })
  })

  test("an option replaces typed grams, and cancel brings the saved ones back", async () => {
    await openGoals(createStore({ ...DEFAULT_GOALS, macros: TYPED_MACROS }))
    await expectNoPreset()
    await choosePreset("Mais proteína")
    await expectMacros({ protein: "210", carbs: "184", fat: "58" })
    await cancel.click()
    await expectMacros({ protein: "160", carbs: "240", fat: "60" })
    await expectNoPreset()
  })

  test("an option chosen over an empty macro clears its error, and waits for an empty day", async () => {
    await openGoals()
    await protein.fill("")
    await userEvent.tab()
    await expect.element(page.getByText(AMOUNT_ERROR)).toBeVisible()
    await choosePreset("Menos carbo")
    await expect.element(page.getByText(AMOUNT_ERROR)).not.toBeInTheDocument()
    await expectMacros({ protein: "184", carbs: "131", fat: "93" })

    await day.fill("")
    await choosePreset("Mais proteína")
    await expectMacros({ protein: "", carbs: "", fat: "" })
    await day.fill("2100")
    await expectMacros({ protein: "210", carbs: "184", fat: "58" })
  })

  test("typing in protein while the day is empty keeps the carbs and the fat", async () => {
    await openGoals()
    await day.fill("")
    await expectMacros({ protein: "", carbs: "", fat: "" })
    await expect.element(protein).toHaveAttribute("placeholder", "–")

    await protein.fill("300")
    await expectMacros({ protein: "300", carbs: "236", fat: "58" })
    await expect.element(gapNotice).not.toBeInTheDocument()
    await expect.element(protein).toHaveAccessibleDescription(/1\.200 kcal.*45%$/)
    await day.fill("2100")
    await expect.element(gapNotice).toBeVisible()
  })

  test("grams become whole when the person leaves the field", async () => {
    await openGoals()
    await protein.fill("160,4")
    await userEvent.tab()
    await expect.element(protein).toHaveValue("160")
  })
})

describe("the fiber", () => {
  test("follows the day until it is typed, and again after it is cleared", async () => {
    await openGoals()
    const recommendation = page.getByText(RECOMMENDATION)
    await expect.element(fiber).toHaveValue("29")
    await expect.element(recommendation).toBeVisible()
    await day.fill("2000")
    await expect.element(fiber).toHaveValue("28")

    await fiber.fill("35")
    await day.fill("2100")
    await expect.element(fiber).toHaveValue("35")
    await expect.element(recommendation).toBeVisible()

    await fiber.fill("")
    await expect.element(fiber).toHaveValue("")
    await userEvent.tab()
    await expect.element(fiber).toHaveValue("29")
    await day.fill("2000")
    await expect.element(fiber).toHaveValue("28")
    await expect.element(recommendation).toBeVisible()
  })

  test("typed fiber reaches the suggestions, and 0 is a real 0", async () => {
    await openGoals()
    await dinner.fill("0")
    await fiber.fill("42")
    await expect.element(getSuggestion("Almoço")).toMatchTextContent("≈ 13 g")
    await fiber.fill("0")
    await userEvent.tab()
    await expect.element(fiber).toHaveValue("0")
    await expect.element(getSuggestion("Almoço")).toMatchTextContent("≈ 0 g")
  })

  test("cleared fiber is saved as the recommendation, without leaving the field", async () => {
    const store = await openGoals(
      createStore({ ...DEFAULT_GOALS, fiber: { kind: "typed", grams: 35 } })
    )
    await expect.element(fiber).toHaveValue("35")
    await fiber.fill("")
    await userEvent.keyboard("{Enter}")
    await expect.element(page.getByRole("button", { name: "Metas salvas" })).toBeVisible()
    expect(await store.read()).toEqual(DEFAULT_GOALS)
    await expect.element(fiber).toHaveValue("29")
  })

  test("the source opens in a new tab", async () => {
    await openGoals()
    await expect.element(source).toHaveAttribute("target", "_blank")
    await expect.element(source).toHaveAttribute("href", SOURCE)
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
    await expect.element(page.getByText(AMOUNT_ERROR)).toBeVisible()
    await expect.element(lunch).toHaveFocus()
    await expect.element(rest).toHaveValue("–")
    expect(await store.read()).toBeNull()
  })

  for (const { name, field, text } of [
    { name: "an empty macro", field: carbs, text: "" },
    { name: "a negative macro", field: fat, text: "-1" },
    { name: "negative fiber", field: fiber, text: "-1" },
  ]) {
    test(`${name} is not saved, shows its error and takes the focus`, async () => {
      const store = await openGoals()
      await field.fill(text)
      await expect.element(page.getByText(AMOUNT_ERROR)).not.toBeInTheDocument()
      await save.click()
      await expect.element(page.getByText(AMOUNT_ERROR)).toBeVisible()
      await expect.element(field).toHaveAttribute("aria-invalid", "true")
      await expect.element(field).toHaveFocus()
      expect(await store.read()).toBeNull()
    })
  }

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
      expect(heights).toHaveLength(3)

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

  for (const { name, field } of [
    { name: "a meal", field: lunch },
    { name: "a macro", field: protein },
    { name: "the fiber", field: fiber },
  ]) {
    test(`the error of ${name} does not move the save button away from the click`, async () => {
      await useNarrowPhone()
      await openGoals()
      await field.fill("-100000")
      const top = getSaveTop()
      await userEvent.tab()
      await expect.element(page.getByText(AMOUNT_ERROR)).toBeVisible()
      expect(getSaveTop()).toBe(top)
    })
  }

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
    await openGoals(createStore({ ...DEFAULT_GOALS, macros: TYPED_MACROS }))
    await expect.element(adjust).toBeVisible()
    expectEasyToTouch([
      ...page.getByRole("textbox").all(),
      ...page.getByRole("button").all(),
      ...PRESETS.map((name) => page.getByText(name, { exact: true })),
      source,
    ])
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

    await typeMacros({ protein: "160", carbs: "240", fat: "60" })
    await expect.element(gapNotice).toBeVisible()
    await expectEnoughContrast()

    await day.fill("")
    await lunch.fill("-1")
    await typeMacros({ protein: "", carbs: "-1", fat: "" })
    await fiber.fill("-1")
    await save.click()
    await expect.element(page.getByText(DAY_ERROR)).toBeVisible()
    expect(page.getByText(AMOUNT_ERROR).all()).toHaveLength(5)
    await expectEnoughContrast()
  })
})
