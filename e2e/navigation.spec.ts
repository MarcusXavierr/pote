import { expect, type Page, test } from "@playwright/test"

const BUILDER = {
  path: "/",
  link: "Montar",
  heading: "Seu pote de hoje",
  title: "Pote · Monte sua marmita e veja as calorias",
}
const LUNCHBOXES = {
  path: "/marmitas",
  link: "Minhas marmitas",
  heading: "Minhas marmitas",
  title: "Minhas marmitas · Pote",
}
const GOALS = {
  path: "/metas",
  link: "Metas",
  heading: "Suas metas",
  title: "Suas metas · Pote",
}

const getMenu = (page: Page) => page.getByRole("navigation", { name: "Principal" })

async function expectScreen(page: Page, { link, heading, title }: typeof BUILDER) {
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading)
  await expect(getMenu(page).locator('[aria-current="page"]')).toHaveText(link)
  await expect(page).toHaveTitle(title)
}

function collectBrowserErrors(page: Page) {
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  return errors
}

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false })

  for (const screen of [BUILDER, LUNCHBOXES, GOALS]) {
    test(`${screen.path} arrives rendered in the HTML`, async ({ page }) => {
      await page.goto(screen.path)
      await expectScreen(page, screen)
      await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /\S/)
    })
  }
})

for (const { url, screen } of [
  { url: "/?marmita=abc123", screen: BUILDER },
  { url: "/marmitas/", screen: LUNCHBOXES },
]) {
  test(`${url} opens its page directly and again through Back`, async ({ page }) => {
    const errors = collectBrowserErrors(page)
    const response = await page.goto(url, { waitUntil: "networkidle" })
    expect(response?.status()).toBe(200)
    await expectScreen(page, screen)

    await getMenu(page).getByRole("link", { name: GOALS.link }).click()
    await expectScreen(page, GOALS)
    await page.goBack()
    await expectScreen(page, screen)
    expect(errors).toEqual([])
  })
}

test("the menu switches pages without reloading", async ({ page }) => {
  const errors = collectBrowserErrors(page)
  let documentLoads = 0
  page.on("request", (request) => {
    if (request.isNavigationRequest()) documentLoads += 1
  })

  await page.goto(BUILDER.path, { waitUntil: "networkidle" })
  for (const screen of [LUNCHBOXES, GOALS, BUILDER]) {
    await getMenu(page).getByRole("link", { name: screen.link }).click()
    await expect(page).toHaveURL(screen.path)
    await expectScreen(page, screen)
  }

  await page.goBack()
  await expect(page).toHaveURL(GOALS.path)
  await expectScreen(page, GOALS)
  expect(documentLoads).toBe(1)
  expect(errors).toEqual([])
})

test("an unknown URL answers 404 and leads back to the builder", async ({ page }) => {
  const errors = collectBrowserErrors(page)
  const response = await page.goto("/nao/existe", { waitUntil: "networkidle" })
  expect(response?.status()).toBe(404)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Página não encontrada")
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex")

  await page.getByRole("link", { name: "Montar uma marmita" }).click()
  await expectScreen(page, BUILDER)
  expect(errors).toEqual([])
})
