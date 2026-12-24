import { AxeBuilder } from "@axe-core/playwright"
import { expect, test } from "@playwright/test"
import {
  collectBrowserErrors,
  countDocumentLoads,
  expectScreen,
  getBox,
  getMenu,
  getMenuButton,
  getMenuLink,
  isMobile,
  openMenu,
  SCREEN_NAMES,
  SCREENS,
} from "./screens"

const PORTUGUESE = SCREENS["pt-BR"]

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false })

  for (const screen of SCREEN_NAMES) {
    test(`${PORTUGUESE[screen].path} arrives rendered in the HTML`, async ({ page }) => {
      await page.goto(PORTUGUESE[screen].path)
      await expectScreen(page, "pt-BR", screen)
      await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /\S/)
    })
  }
})

for (const { url, screen } of [
  { url: "/?marmita=abc123", screen: "builder" },
  { url: "/marmitas/", screen: "lunchboxes" },
] as const) {
  test(`${url} opens its page directly and again through Back`, async ({ page }) => {
    const errors = collectBrowserErrors(page)
    const response = await page.goto(url, { waitUntil: "networkidle" })
    expect(response?.status()).toBe(200)
    await expectScreen(page, "pt-BR", screen)

    await openMenu(page)
    await getMenuLink(page, "pt-BR", "goals").click()
    await expectScreen(page, "pt-BR", "goals")
    await page.goBack()
    await expectScreen(page, "pt-BR", screen)
    expect(errors).toEqual([])
  })
}

test("the menu switches pages without reloading", async ({ page }) => {
  const errors = collectBrowserErrors(page)
  const documentLoads = countDocumentLoads(page)

  await page.goto(PORTUGUESE.builder.path, { waitUntil: "networkidle" })
  for (const screen of ["lunchboxes", "goals", "builder"] as const) {
    await openMenu(page)
    await getMenuLink(page, "pt-BR", screen).click()
    await expect(page).toHaveURL(PORTUGUESE[screen].path)
    await expectScreen(page, "pt-BR", screen)
  }

  await page.goBack()
  await expect(page).toHaveURL(PORTUGUESE.goals.path)
  await expectScreen(page, "pt-BR", "goals")
  expect(documentLoads.count).toBe(1)
  expect(errors).toEqual([])
})

test.describe("mobile menu", () => {
  test.skip(({ viewport }) => !isMobile(viewport), "the tabs replace it on desktop")

  test("lists the pages and the languages, and closes with Escape, a tap outside or a choice", async ({
    page,
  }) => {
    await page.goto("/metas", { waitUntil: "networkidle" })
    const button = getMenuButton(page)
    const menu = getMenu(page, "pt-BR")
    await expect(button).toHaveText("Metas")
    await expect(menu).toBeHidden()

    await button.click()
    await expect(menu.getByRole("link")).toHaveText(["Montar", "Minhas marmitas", "Metas"])
    await expect(menu.locator('[aria-current="page"]')).toHaveText("Metas")
    await expect(menu.locator("svg").filter({ visible: true })).toHaveCount(1)
    await expect(getMenuLink(page, "pt-BR", "goals").locator("svg")).toBeVisible()
    await expect(page.getByRole("link", { name: "Português" })).toBeVisible()
    await expect(page.getByRole("link", { name: "English" })).toBeVisible()

    await page.keyboard.press("Escape")
    await expect(menu).toBeHidden()

    await button.click()
    await expect(menu).toBeVisible()
    const { width, height } = page.viewportSize() ?? { width: 0, height: 0 }
    await page.mouse.click(width / 2, height - 1)
    await expect(menu).toBeHidden()

    await button.click()
    await getMenuLink(page, "pt-BR", "lunchboxes").click()
    await expect(page).toHaveURL("/marmitas")
    await expectScreen(page, "pt-BR", "lunchboxes")
  })

  test("its button fits next to the logo on the narrowest phone", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await page.goto("/marmitas")
    const button = await getBox(getMenuButton(page))
    const logo = await getBox(page.getByRole("link", { name: "pote." }))
    expect(button.y).toBeLessThan(logo.y + logo.height)
  })

  test("its texts have enough contrast", async ({ page }) => {
    await page.goto("/metas", { waitUntil: "networkidle" })
    await getMenuButton(page).click()
    await expect(getMenu(page, "pt-BR")).toBeVisible()

    const { violations } = await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze()
    expect(violations).toEqual([])
  })

  test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false })

    test("opens on the 404, where no page is the current one", async ({ page }) => {
      await page.goto("/nao/existe")
      await expect(getMenuButton(page)).toHaveText("Menu")
      await getMenuButton(page).click()

      const menu = getMenu(page, "pt-BR")
      await expect(menu.getByRole("link")).toHaveText(["Montar", "Minhas marmitas", "Metas"])
      await expect(menu.locator("[aria-current]")).toHaveCount(0)
      await expect(menu.locator("svg").filter({ visible: true })).toHaveCount(0)
    })
  })
})

test.describe("desktop header", () => {
  test.skip(({ viewport }) => isMobile(viewport), "the menu replaces it on mobile")

  test("shows every page and language with no menu to open", async ({ page }) => {
    await page.goto("/metas")
    await expect(getMenu(page, "pt-BR").getByRole("link")).toHaveText([
      "Montar",
      "Minhas marmitas",
      "Metas",
    ])
    await expect(page.getByRole("link", { name: "Português" })).toBeVisible()
    await expect(page.getByRole("link", { name: "English" })).toBeVisible()
    await expect(getMenuButton(page)).toBeHidden()
  })
})

test("an unknown URL answers 404 and leads back to the builder", async ({ page }) => {
  const errors = collectBrowserErrors(page)
  const response = await page.goto("/nao/existe", { waitUntil: "networkidle" })
  expect(response?.status()).toBe(404)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Página não encontrada")
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex")

  await page.getByRole("link", { name: "Montar uma marmita" }).click()
  await expectScreen(page, "pt-BR", "builder")
  expect(errors).toEqual([])
})
