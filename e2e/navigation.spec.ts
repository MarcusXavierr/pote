import { expect, test } from "@playwright/test"
import {
  collectBrowserErrors,
  countDocumentLoads,
  expectScreen,
  getMenuLink,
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
