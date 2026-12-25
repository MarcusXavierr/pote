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
