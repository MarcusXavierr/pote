import { expect, type Page, test } from "@playwright/test"
import { collectBrowserErrors, SCREENS } from "./screens"

const FOODS_FILE = /\/assets\/foods-[\w-]+\.json$/

const TEXTS = {
  "pt-BR": {
    field: "Buscar alimento",
    typed: "macaxeira",
    second: "Mandioca, frita · macaxeira",
    values: ["300", "1,4", "50,3", "11,2", "1,9"],
  },
  en: {
    field: "Search for a food",
    typed: "rice",
    second: "Rice noodles, dry",
    values: ["364", "6", "80.2", "0.6", "1.6"],
  },
}

const search = (page: Page, locale: keyof typeof TEXTS) =>
  page.getByRole("searchbox", { name: TEXTS[locale].field }).fill(TEXTS[locale].typed)

for (const locale of ["pt-BR", "en"] as const) {
  const { path } = SCREENS[locale].builder
  const { typed, second, values } = TEXTS[locale]

  test(`"${typed}" on ${path} finds foods, and the second one opens`, async ({ page }) => {
    const errors = collectBrowserErrors(page)
    await page.goto(path)
    await search(page, locale)
    const result = page.getByRole("listitem").nth(1)
    await expect(result.getByRole("button")).toContainText(second)
    await result.getByRole("button").click()
    await expect(result.getByRole("definition")).toHaveText(values)
    // They fade in, which needs the page's `AnimationProvider`.
    await expect(result.locator("dl")).toHaveCSS("opacity", "1")
    expect(errors).toEqual([])
  })
}

test("the foods come from one file that the browser can keep, and from nowhere else", async ({
  page,
}) => {
  const files: { url: string; body: Promise<string> }[] = []
  page.on("response", (response) => {
    const type = response.request().resourceType()
    if (["document", "script", "fetch"].includes(type)) {
      files.push({ url: response.url(), body: response.text() })
    }
  })
  await page.goto("/", { waitUntil: "networkidle" })

  const withFoods: string[] = []
  for (const { url, body } of files) {
    if ((await body).includes("Arroz carreteiro")) withFoods.push(url)
  }
  expect(withFoods).toEqual([expect.stringMatching(FOODS_FILE)])
  expect(files.length).toBeGreaterThan(2)
})

test("what is typed before the JavaScript arrives is searched when it does", async ({ page }) => {
  const errors = collectBrowserErrors(page)
  const listeners: (() => void)[] = []
  const released = new Promise<void>((resolve) => {
    listeners.push(resolve)
  })
  await page.route(/\/assets\/.*\.js$/, async (route) => {
    await released
    await route.continue()
  })
  await page.goto("/", { waitUntil: "commit" })
  await search(page, "pt-BR")

  for (const release of listeners) release()
  await expect(page.getByRole("button", { name: /^Mandioca, cozida/ })).toBeVisible()
  await expect(page.getByRole("searchbox")).toHaveValue("macaxeira")
  expect(errors).toEqual([])
})
