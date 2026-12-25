import { expect, type Page, test } from "@playwright/test"
import {
  collectBrowserErrors,
  countDocumentLoads,
  expectScreen,
  getMenuLink,
  openMenu,
  SCREENS,
} from "./screens"

const FOODS = [
  "Peito de frango sem pele, grelhado",
  "Arroz branco, cozido",
  "Feijão carioca, cozido",
]

const getKcal = (page: Page) => page.getByRole("textbox", { name: "Calorias do pote" })
const getNames = (page: Page) => page.getByRole("article").getByRole("heading")

async function buildPot(page: Page, kcal: string) {
  await getKcal(page).fill(kcal)
  await getKcal(page).press("Enter")
  for (const food of FOODS) {
    await page.getByRole("searchbox").fill(food)
    await page.getByRole("button", { name: `Pôr no pote: ${food}`, exact: true }).click()
  }
}

async function savePot(page: Page, name: string) {
  await page.getByRole("button", { name: "Salvar marmita", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Salvar marmita" })
  await dialog.getByRole("textbox", { name: "Nome da marmita" }).fill(name)
  await dialog.getByRole("button", { name: "Salvar marmita", exact: true }).click()
  await expect(page).toHaveURL(SCREENS["pt-BR"].lunchboxes.path)
  await expectScreen(page, "pt-BR", "lunchboxes")
  await expect(page.getByRole("dialog")).toHaveCount(0)
}

async function open(page: Page, screen: "builder" | "goals") {
  await openMenu(page)
  await getMenuLink(page, "pt-BR", screen).click()
  await expectScreen(page, "pt-BR", screen)
}

test("a saved pot opens the list with it first, and it stays", async ({ page }) => {
  const errors = collectBrowserErrors(page)
  const documentLoads = countDocumentLoads(page)
  const isNew = page.getByText("Nova", { exact: true })

  await page.goto(SCREENS["pt-BR"].builder.path)
  await buildPot(page, "560")
  await savePot(page, "Frango com arroz")
  const first = page.getByRole("article", { name: "Frango com arroz" })
  await expect(first).toContainText("560 kcal · 471 g")
  await expect(first).toContainText("Nova")
  await expect(first).toBeFocused()

  await open(page, "builder")
  await expect(page.getByText(SCREENS["pt-BR"].builder.intro)).toBeVisible()
  await expect(getKcal(page)).toHaveValue("650")
  await expect(page.getByRole("button", { name: "Desfazer" })).toHaveAttribute(
    "aria-disabled",
    "true"
  )

  await buildPot(page, "800")
  await savePot(page, "Marmita da janta")
  await expect(getNames(page)).toHaveText(["Marmita da janta", "Frango com arroz"])
  await expect(isNew).toHaveCount(1)
  await expect(page.getByRole("article").first()).toContainText("Nova")

  await open(page, "goals")
  await page.goBack()
  await expect(getNames(page)).toHaveText(["Marmita da janta", "Frango com arroz"])
  await expect(isNew).toHaveCount(0)
  expect(documentLoads.count).toBe(1)

  await page.reload()
  await expect(getNames(page)).toHaveText(["Marmita da janta", "Frango com arroz"])
  await page.goto(SCREENS.en.lunchboxes.path)
  await expect(getNames(page)).toHaveText(["Marmita da janta", "Frango com arroz"])
  await expect(page.getByRole("article").last()).toContainText("Lunch")
  await expect(page.getByRole("article").last()).toContainText("560 kcal · 471 g")
  expect(errors).toEqual([])
})

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false })

  for (const [locale, none] of [
    ["pt-BR", "Nenhuma marmita salva ainda."],
    ["en", "No saved lunchboxes yet."],
  ] as const) {
    const { path, heading, intro } = SCREENS[locale].lunchboxes
    test(`${path} shows its title and that there is nothing saved`, async ({ page }) => {
      await page.goto(path)
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading)
      await expect(page.getByText(intro)).toBeVisible()
      await expect(page.getByText(none)).toBeVisible()
      await expect(page.locator("article").filter({ visible: true })).toHaveCount(0)
    })
  }
})
