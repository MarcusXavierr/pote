import { expect, type Page, test } from "@playwright/test"
import {
  collectBrowserErrors,
  countDocumentLoads,
  getBox,
  getMenuLink,
  openMenu,
  SCREENS,
} from "./screens"

const TEXTS = {
  "pt-BR": {
    kcal: "Calorias do pote",
    empty: "Seu pote está vazio. Busque um alimento pra começar.",
    chicken: "Peito de frango sem pele, grelhado",
    rice: "Arroz branco, cozido",
    gramsOf: "Gramas de",
    locked: "Fixo:",
    weight: "Peso do pote:",
  },
  en: {
    kcal: "Calories in the pot",
    empty: "Your pot is empty. Search for a food to start.",
    chicken: "Chicken breast without skin, grilled",
    rice: "White rice, cooked",
    gramsOf: "Grams of",
    locked: "Locked:",
    weight: "Weight of the pot:",
  },
}

type Locale = keyof typeof TEXTS

const getKcal = (page: Page, locale: Locale) =>
  page.getByRole("textbox", { name: TEXTS[locale].kcal, exact: true })

const getGrams = (page: Page, locale: Locale, food: "chicken" | "rice") =>
  page.getByRole("textbox", { name: `${TEXTS[locale].gramsOf} ${TEXTS[locale][food]}` })

const getBlock = (page: Page, name: string) =>
  getBox(page.locator("[data-block]", { hasText: name }))

async function add(page: Page, name: string) {
  await page.getByRole("searchbox").fill(name)
  await page.getByRole("button", { name: `Pôr no pote: ${name}`, exact: true }).click()
}

/** 1200 kcal with 300 g of rice, and the chicken locked. */
async function expectPot(page: Page, locale: Locale) {
  const { locked, chicken, rice, weight } = TEXTS[locale]
  await expect(getKcal(page, locale)).toHaveValue("1200")
  await expect(getGrams(page, locale, "rice")).toHaveValue("300")
  await expect(getGrams(page, locale, "chicken")).toHaveValue("513")
  const getLock = (name: string) => page.getByRole("button", { name: `${locked} ${name}` })
  await expect(getLock(chicken)).toHaveAttribute("aria-pressed", "true")
  await expect(getLock(rice)).toHaveAttribute("aria-pressed", "false")

  // The drawing, where the chicken is the heaviest and stays on the left.
  await expect(page.getByText(`${weight} 813 g`)).toBeVisible()
  await expect(page.locator("[data-block]")).toHaveCount(2)
  // Again until it passes, because a change of the pot moves the blocks.
  await expect(async () => {
    const [chickenBox, riceBox] = [await getBlock(page, chicken), await getBlock(page, rice)]
    expect(chickenBox.x + chickenBox.width).toBeLessThan(riceBox.x)
    expect(chickenBox.width).toBeGreaterThan(riceBox.width)
  }).toPass({ timeout: 5000 })
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth)
}

test("the pot survives a visit to the goals, a reload and the other language", async ({ page }) => {
  const errors = collectBrowserErrors(page)
  const { chicken, rice } = TEXTS["pt-BR"]
  await page.goto(SCREENS["pt-BR"].builder.path)
  await getKcal(page, "pt-BR").fill("1200")
  await add(page, chicken)
  await add(page, rice)
  await getGrams(page, "pt-BR", "rice").fill("300")
  await getGrams(page, "pt-BR", "rice").press("Enter")
  await page.getByRole("button", { name: `Fixo: ${chicken}` }).click()
  await expectPot(page, "pt-BR")

  await openMenu(page)
  await getMenuLink(page, "pt-BR", "goals").click()
  await expect(page).toHaveURL(SCREENS["pt-BR"].goals.path)
  await openMenu(page)
  await getMenuLink(page, "pt-BR", "builder").click()
  await expect(page.getByRole("heading", { level: 1, name: "Seu pote de hoje" })).toBeVisible()
  await expectPot(page, "pt-BR")

  // The history is still there too. Undoing the lock and locking again ends in the same pot.
  const lock = page.getByRole("button", { name: `Fixo: ${chicken}` })
  await page.getByRole("button", { name: "Desfazer" }).click()
  await expect(lock).toHaveAttribute("aria-pressed", "false")
  await lock.click()

  await page.reload()
  await expectPot(page, "pt-BR")

  await openMenu(page)
  await page.getByRole("link", { name: "English", exact: true }).click()
  await expect(page).toHaveURL(`${SCREENS.en.builder.path}?m=1200.t3-300.t410-513`)
  await expectPot(page, "en")
  const changeGoals = page.getByRole("link", { name: "Change goals", exact: true })
  await expect(changeGoals).toHaveAttribute("href", SCREENS.en.goals.path)
  expect(errors).toEqual([])
})

test("the first pot is next to the default goals, and saving goals takes the notice away", async ({
  page,
}) => {
  const errors = collectBrowserErrors(page)
  const documentLoads = countDocumentLoads(page)
  const { rice } = TEXTS["pt-BR"]
  const protein = page.getByRole("definition").first()
  const addOil = page.getByRole("button", { name: "Pôr 10 g de azeite", exact: true })
  const oil = page.getByRole("textbox", { name: "Gramas de Azeite de oliva extra virgem" })
  const undo = page.getByRole("button", { name: "Desfazer" })
  const bars = page.locator("[data-bar]")
  const notice = page.getByText(/^Meta padrão: 2100\s*kcal por dia/)
  const changeGoals = page.getByRole("link", { name: "Mudar metas", exact: true })

  await page.goto("/")
  await add(page, rice)
  await expect(protein).toContainText("de ~49 g")
  await expect(bars).toHaveCount(4)
  await expect(notice).toBeVisible()
  await expect(addOil).toBeVisible()

  await changeGoals.click()
  await expect(page).toHaveURL(SCREENS["pt-BR"].goals.path)
  // Even the same goals, once they are saved, are the person's own.
  await page.getByRole("button", { name: "Salvar metas" }).click()
  await expect(page.getByRole("button", { name: "Metas salvas" })).toBeVisible()
  await openMenu(page)
  await getMenuLink(page, "pt-BR", "builder").click()

  await expect(getGrams(page, "pt-BR", "rice")).toHaveValue("508")
  await expect(protein).toContainText("de ~49 g")
  await expect(bars).toHaveCount(4)
  await expect(notice).toHaveCount(0)
  await expect(changeGoals).toHaveCount(0)
  await expect(page.getByText("Usou óleo ou azeite no preparo?")).toBeVisible()
  await addOil.click()
  await expect(oil).toHaveValue("10")
  await expect(getKcal(page, "pt-BR")).toHaveValue("650")
  await expect(addOil).toBeHidden()
  const counted = page.getByText(/^Você usou óleo no preparo, então contamos 10\s*g de azeite/)
  await expect(counted).toBeVisible()
  // It comes from the pot, so nothing has to remember it.
  await expect(page).toHaveURL(/t260-10/)
  await undo.click()
  await expect(oil).toHaveCount(0)
  await expect(addOil).toBeVisible()

  // The history from before the visit to the goals.
  await undo.click()
  await expect(getGrams(page, "pt-BR", "rice")).toHaveCount(0)
  expect(documentLoads.count).toBe(1)
  expect(errors).toEqual([])
})

test("a food that enters the pot ends up visible", async ({ page }) => {
  await page.goto("/")
  await add(page, TEXTS["pt-BR"].rice)
  const row = page.locator("[data-food]")
  // Both fade in, which needs the page's `AnimationProvider`.
  await expect(row.locator("..")).toHaveCSS("opacity", "1")
  await expect(page.locator("[data-block]").locator("..")).toHaveCSS("opacity", "1")
})

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false })

  for (const locale of ["pt-BR", "en"] as const) {
    const { path, heading } = SCREENS[locale].builder
    test(`${path} shows its title and the empty pot`, async ({ page }) => {
      await page.goto(path)
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading)
      await expect(page.getByText(TEXTS[locale].empty)).toBeVisible()
      await expect(page.getByText("650", { exact: true })).toBeVisible()
      await expect(page.getByRole("definition")).toHaveText(["0 g", "0 g", "0 g", "0 g"], {
        useInnerText: true,
      })
      // Nothing works here, not even the goals page.
      await expect(page.getByRole("link", { name: /Mudar metas|Change goals/ })).toHaveCount(0)
    })
  }
})
