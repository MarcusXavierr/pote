import { expect, type Page, test } from "@playwright/test"
import { collectBrowserErrors, openMenu, SCREENS } from "./screens"

const KEY = "pote:goals"
const DAMAGED = '{"version":1,"data":{"dailyKcal":"muito"}}'

const TEXTS = {
  "pt-BR": { day: "Meta diária", lunch: /almoço/i, dinner: /janta/i, rest: /café/i },
  en: { day: "Daily goal", lunch: "Lunch", dinner: "Dinner", rest: "Breakfast and snacks" },
}

const getField = (page: Page, name: string | RegExp) => page.getByRole("textbox", { name })

const readStored = (page: Page) => page.evaluate((key) => localStorage.getItem(key), KEY)

async function expectGoals(
  page: Page,
  locale: keyof typeof TEXTS,
  goals: Record<keyof (typeof TEXTS)["en"], string>
) {
  for (const field of ["day", "lunch", "dinner", "rest"] as const) {
    await expect(getField(page, TEXTS[locale][field])).toHaveValue(goals[field])
  }
}

test("saved goals are still there after a reload and in the other language", async ({ page }) => {
  const errors = collectBrowserErrors(page)
  const { day, lunch, dinner } = TEXTS["pt-BR"]
  await page.goto(SCREENS["pt-BR"].goals.path)
  await getField(page, day).fill("2000")
  await getField(page, lunch).fill("700")
  await getField(page, dinner).fill("0")
  await page.getByRole("button", { name: "Salvar metas" }).click()
  await expect(page.getByRole("button", { name: "Metas salvas" })).toBeVisible()

  await page.reload()
  await expectGoals(page, "pt-BR", { day: "2.000", lunch: "700", dinner: "0", rest: "1.300" })

  await openMenu(page)
  await page.getByRole("link", { name: "English", exact: true }).click()
  await expect(page).toHaveURL(SCREENS.en.goals.path)
  await expectGoals(page, "en", { day: "2,000", lunch: "700", dinner: "0", rest: "1,300" })
  expect(errors).toEqual([])
})

test("damaged goals show a notice and stay stored until the next save", async ({ page }) => {
  const errors = collectBrowserErrors(page)
  const notice = page.getByText("Não deu pra ler suas metas salvas.")
  await page.goto(SCREENS["pt-BR"].goals.path)
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [KEY, DAMAGED] as const)

  await page.reload()
  await expect(notice).toBeVisible()
  await expectGoals(page, "pt-BR", { day: "2.100", lunch: "650", dinner: "650", rest: "800" })
  expect(await readStored(page)).toBe(DAMAGED)

  await page.getByRole("button", { name: "Salvar metas" }).click()
  await expect(notice).toBeHidden()
  expect(JSON.parse((await readStored(page)) ?? "")).toMatchObject({
    version: 1,
    data: { dailyKcal: 2100, split: { kind: "suggested", meals: "both" } },
  })
  expect(errors).toEqual([])
})

const MACRO_TEXTS = {
  "pt-BR": {
    protein: "Proteína",
    carbs: "Carboidrato",
    fat: "Gordura",
    fiber: "Fibras pelo menos",
    source: "Ver a fonte (abre em outra aba)",
    url: "https://www.scielo.br/j/abem/a/PZdwfM5xZKG8BmB9YH59crf/?lang=pt",
  },
  en: {
    protein: "Protein",
    carbs: "Carbs",
    fat: "Fat",
    fiber: "Fiber at least",
    source: "See the source (opens in a new tab)",
    url: "https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/reference-values-macronutrients.html",
  },
}

test("saved macros and fiber are still there after a reload and in the other language", async ({
  page,
  context,
}) => {
  const errors = collectBrowserErrors(page)
  // The sources of the fiber are other people's sites, and the test never opens them.
  await context.route(/scielo\.br|canada\.ca/, (route) =>
    route.fulfill({ contentType: "text/html", body: "<h1>14 g</h1>" })
  )
  const getMacro = (
    locale: keyof typeof MACRO_TEXTS,
    name: "protein" | "carbs" | "fat" | "fiber"
  ) => page.getByRole("textbox", { name: MACRO_TEXTS[locale][name], exact: true })

  async function expectMacrosAndSource(locale: keyof typeof MACRO_TEXTS) {
    await expect(getMacro(locale, "protein")).toHaveValue("160")
    await expect(getMacro(locale, "carbs")).toHaveValue("240")
    await expect(getMacro(locale, "fat")).toHaveValue("60")
    await expect(getMacro(locale, "fiber")).toHaveValue("35")

    const { source, url } = MACRO_TEXTS[locale]
    const newTab = page.waitForEvent("popup")
    await page.getByRole("link", { name: source, exact: true }).click()
    const sourcePage = await newTab
    await expect(sourcePage).toHaveURL(url)
    await sourcePage.close()
  }

  await page.goto(SCREENS["pt-BR"].goals.path)
  await getMacro("pt-BR", "protein").fill("160")
  await getMacro("pt-BR", "carbs").fill("240")
  await getMacro("pt-BR", "fat").fill("60")
  await getMacro("pt-BR", "fiber").fill("35")
  await page.getByRole("button", { name: "Salvar metas" }).click()
  await expect(page.getByRole("button", { name: "Metas salvas" })).toBeVisible()

  await page.reload()
  await expectMacrosAndSource("pt-BR")

  await openMenu(page)
  await page.getByRole("link", { name: "English", exact: true }).click()
  await expect(page).toHaveURL(SCREENS.en.goals.path)
  await expectMacrosAndSource("en")
  expect(errors).toEqual([])
})
