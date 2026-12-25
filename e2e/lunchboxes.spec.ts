import { expect, type Page, test } from "@playwright/test"
import {
  collectBrowserErrors,
  countDocumentLoads,
  expectScreen,
  getMenuLink,
  openMenu,
  SCREENS,
} from "./screens"

const CHICKEN = "Peito de frango sem pele, grelhado"
const RICE = "Arroz branco, cozido"
const FOODS = [CHICKEN, RICE, "Feijão carioca, cozido"]
const FIVE = [CHICKEN, RICE, "Feijão preto, cozido", "Brócolis, cozido", "Cenoura, cozida"]

const getKcal = (page: Page) => page.getByRole("textbox", { name: "Calorias do pote" })
const getNames = (page: Page) => page.getByRole("article").getByRole("heading")

const getGrams = (page: Page, food: string) =>
  page.getByRole("textbox", { name: `Gramas de ${food}`, exact: true })

async function buildPot(page: Page, kcal: string, foods = FOODS) {
  await getKcal(page).fill(kcal)
  await getKcal(page).press("Enter")
  for (const food of foods) {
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
  const isNew = page.getByRole("article").getByText("Nova", { exact: true })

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

test("a saved lunchbox is used again and updated, from the goals to the reload", async ({
  page,
}) => {
  const errors = collectBrowserErrors(page)
  const title = page.getByRole("heading", { level: 1 })
  const card = page.getByRole("article", { name: "Frango com arroz" })

  async function typeRice(grams: string) {
    await getGrams(page, RICE).fill(grams)
    await getGrams(page, RICE).press("Enter")
  }
  async function expectGrams(...grams: number[]) {
    for (const [index, food] of FIVE.entries()) {
      await expect(getGrams(page, food)).toHaveValue(String(grams[index]))
    }
  }
  async function useAgain() {
    await card.getByRole("button", { name: "Usar" }).click()
    await expect(page).toHaveURL(SCREENS["pt-BR"].builder.path)
    await expect(title).toHaveText("Frango com arroz")
    // The button that had the focus went away with its page.
    await expect(title).toBeFocused()
  }

  await page.goto(SCREENS["pt-BR"].goals.path)
  await page.getByRole("textbox", { name: "Meta diária" }).fill("2100")
  await page.getByRole("button", { name: "Salvar metas" }).click()
  await expect(page.getByRole("button", { name: "Metas salvas" })).toBeVisible()
  await open(page, "builder")
  await buildPot(page, "560", FIVE)
  await typeRice("100")
  await expectGrams(148, 100, 199, 80, 80)
  await savePot(page, "Frango com arroz")
  await expect(card).toContainText("560 kcal · 607 g")

  await useAgain()
  await expect(getKcal(page)).toHaveValue("560")
  await expectGrams(148, 100, 199, 80, 80)
  await typeRice("150")
  await expectGrams(123, 150, 166, 80, 80)
  await page.getByRole("button", { name: "Atualizar marmita", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Atualizar marmita" })
  await expect(dialog.getByRole("textbox", { name: "Nome da marmita" })).toHaveValue(
    "Frango com arroz"
  )
  await expect(dialog.getByRole("radio", { name: "Almoço" })).toBeChecked()
  await dialog.getByRole("button", { name: "Atualizar marmita", exact: true }).click()
  await expectScreen(page, "pt-BR", "lunchboxes")
  await expect(getNames(page)).toHaveText(["Frango com arroz"])
  await expect(card).toContainText("560 kcal · 599 g")
  await expect(card).toContainText("Usada hoje")

  await page.reload()
  await useAgain()
  await expectGrams(123, 150, 166, 80, 80)
  // The link to the lunchbox is in the draft, and never in the URL.
  await page.reload()
  await expect(title).toHaveText("Frango com arroz")
  await expect(page).toHaveURL(SCREENS["pt-BR"].builder.path)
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
