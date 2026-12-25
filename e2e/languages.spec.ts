import { expect, type Page, test } from "@playwright/test"
import {
  collectBrowserErrors,
  countDocumentLoads,
  expectScreen,
  getBox,
  getMenu,
  getMenuLink,
  isMobile,
  type Locale,
  LOCALES,
  openMenu,
  SCREEN_NAMES,
  SCREENS,
} from "./screens"

const SITE = "https://pote.prinplup.dev"
const LANGUAGES: Record<Locale, { name: string; short: string; other: Locale }> = {
  "pt-BR": { name: "Português", short: "PT", other: "en" },
  en: { name: "English", short: "EN", other: "pt-BR" },
}

const getLanguageLink = (page: Page, locale: Locale) =>
  page.getByRole("link", { name: LANGUAGES[locale].name, exact: true })

/** The licenses of the food values ask for these on every page, as the file has them. */
const CREDITS = [
  "NEPA/UNICAMP. Tabela Brasileira de Composição de Alimentos (TACO). 4ª edição revisada e ampliada. Campinas, 2011.",
  "U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. fdc.nal.usda.gov.",
]

const expectCredits = (page: Page) =>
  expect(page.getByRole("contentinfo").getByRole("listitem")).toHaveText(CREDITS)

const getAlternates = (page: Page) =>
  page
    .locator('link[rel="alternate"]')
    .evaluateAll((links) =>
      links.map((link) => [link.getAttribute("hreflang"), link.getAttribute("href")])
    )

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false })

  for (const locale of LOCALES) {
    for (const screen of SCREEN_NAMES) {
      const { path, intro, description } = SCREENS[locale][screen]

      test(`${path} arrives in ${locale}, with its menu, alternates and switch`, async ({
        page,
      }) => {
        const response = await page.goto(path)
        expect(response?.status()).toBe(200)
        await expectScreen(page, locale, screen)
        await expect(page.getByText(intro, { exact: true })).toBeVisible()
        await expect(page.locator('meta[name="description"]')).toHaveAttribute(
          "content",
          description
        )

        await expectCredits(page)

        await openMenu(page)
        for (const target of SCREEN_NAMES) {
          await expect(getMenuLink(page, locale, target)).toHaveAttribute(
            "href",
            SCREENS[locale][target].path
          )
        }

        expect(await getAlternates(page)).toEqual([
          ["pt-BR", SITE + SCREENS["pt-BR"][screen].path],
          ["en", SITE + SCREENS.en[screen].path],
          ["x-default", SITE + SCREENS["pt-BR"][screen].path],
        ])

        for (const language of LOCALES) {
          const link = getLanguageLink(page, language)
          await expect(link).toHaveText(LANGUAGES[language].short)
          await expect(link).toHaveAttribute("lang", language)
          await expect(link).toHaveAttribute("href", SCREENS[language][screen].path)
        }
        await expect(getLanguageLink(page, locale)).toHaveAttribute("aria-current", "true")
        await expect(getLanguageLink(page, LANGUAGES[locale].other)).not.toHaveAttribute(
          "aria-current"
        )
      })
    }
  }

  test("the switch leaves the query string out", async ({ page }) => {
    await page.goto("/?marmita=abc123")
    await openMenu(page)
    await expect(getLanguageLink(page, "en")).toHaveAttribute("href", "/en")
  })
})

for (const { from, to, screen } of [
  { from: "pt-BR", to: "en", screen: "lunchboxes" },
  { from: "en", to: "pt-BR", screen: "goals" },
] as const) {
  test(`switching ${SCREENS[from][screen].path} to ${to} and going Back`, async ({ page }) => {
    const errors = collectBrowserErrors(page)
    await page.goto(SCREENS[from][screen].path, { waitUntil: "networkidle" })
    await openMenu(page)
    await getLanguageLink(page, to).click()
    await expect(page).toHaveURL(SCREENS[to][screen].path)
    await expectScreen(page, to, screen)

    await page.goBack()
    await expect(page).toHaveURL(SCREENS[from][screen].path)
    await expectScreen(page, from, screen)
    expect(errors).toEqual([])
  })
}

for (const { url, to, target, screen } of [
  { url: "/?marmita=abc123", to: "en", target: "/en?marmita=abc123", screen: "builder" },
  // The router would turn this id into a number and the repeated key into JSON.
  {
    url: "/?marmita=12345e67&tag=a&tag=b",
    to: "en",
    target: "/en?marmita=12345e67&tag=a&tag=b",
    screen: "builder",
  },
  {
    url: "/en/goals?marmita=abc123",
    to: "pt-BR",
    target: "/metas?marmita=abc123",
    screen: "goals",
  },
] as const) {
  test(`the switch takes ${url} to ${target}`, async ({ page }) => {
    await page.goto(url, { waitUntil: "networkidle" })
    await openMenu(page)
    await expect(getLanguageLink(page, to)).toHaveAttribute("href", target)
    await getLanguageLink(page, to).click()
    await expect(page).toHaveURL(target)
    await expectScreen(page, to, screen)
  })
}

for (const { url, opened } of [
  { url: "/en", opened: "builder" },
  { url: "/en/", opened: "builder" },
  { url: "/en/goals/", opened: "goals" },
] as const) {
  test(`the English menu from ${url} never reloads the page`, async ({ page }) => {
    const errors = collectBrowserErrors(page)
    const documentLoads = countDocumentLoads(page)

    await page.goto(url, { waitUntil: "networkidle" })
    await openMenu(page)
    await getMenuLink(page, "en", opened).click()
    await expect(page).toHaveURL(url)
    await expectScreen(page, "en", opened)
    await openMenu(page)
    await expect(getLanguageLink(page, "pt-BR")).toHaveAttribute(
      "href",
      SCREENS["pt-BR"][opened].path
    )

    for (const screen of ["lunchboxes", "goals", "builder"] as const) {
      await getMenuLink(page, "en", screen).click()
      await expect(page).toHaveURL(SCREENS.en[screen].path)
      await expectScreen(page, "en", screen)
      await openMenu(page)
      await expect(getLanguageLink(page, "pt-BR")).toHaveAttribute(
        "href",
        SCREENS["pt-BR"][screen].path
      )
    }

    // On mobile the menu is still open here, and Back closes it.
    await page.goBack()
    await expect(page).toHaveURL(SCREENS.en.goals.path)
    await expectScreen(page, "en", "goals")
    expect(documentLoads.count).toBe(1)
    expect(errors).toEqual([])
  })
}

test("clicking the current language keeps the page and the language", async ({ page }) => {
  const errors = collectBrowserErrors(page)
  await page.goto("/en/goals", { waitUntil: "networkidle" })
  await openMenu(page)
  await getMenuLink(page, "en", "builder").click()
  await expect(page).toHaveURL("/en")
  await expectScreen(page, "en", "builder")
  await openMenu(page)

  // The browser replaces the history entry, because the link points to the page it is on.
  const reload = page.waitForEvent("load")
  await getLanguageLink(page, "en").click()
  await reload
  await expect(page).toHaveURL("/en")
  await expectScreen(page, "en", "builder")

  await page.goBack()
  await expect(page).toHaveURL("/en/goals")
  await expectScreen(page, "en", "goals")
  expect(errors).toEqual([])
})

test("the switch works from the keyboard", async ({ page }) => {
  await page.goto("/metas", { waitUntil: "networkidle" })
  await openMenu(page)
  await getLanguageLink(page, "en").focus()
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL("/en/goals")
  await expectScreen(page, "en", "goals")
})

for (const url of ["/nao/existe", "/en/nada", "/en/goals/extra"]) {
  test(`${url} answers 404 in both languages`, async ({ page }) => {
    const response = await page.goto(url)
    expect(response?.status()).toBe(404)
    await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR")
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex")
    await expect(page).toHaveTitle("Página não encontrada / Page not found · Pote")
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Página não encontrada")
    await expect(page.getByRole("heading", { level: 2 })).toHaveText("Page not found")
    await expect(page.locator('section[lang="pt-BR"]')).toContainText("Esse endereço não existe.")
    await expect(page.locator('section[lang="en"]')).toContainText("This address doesn't exist.")

    await expect(page.getByRole("link", { name: "Montar uma marmita" })).toHaveAttribute(
      "href",
      "/"
    )
    await expect(page.getByRole("link", { name: "Build a lunchbox" })).toHaveAttribute(
      "href",
      "/en"
    )
    await expectCredits(page)
    await openMenu(page)
    for (const locale of LOCALES) {
      const link = getLanguageLink(page, locale)
      await expect(link).toHaveAttribute("href", SCREENS[locale].builder.path)
      await expect(link).not.toHaveAttribute("aria-current")
    }
    expect(await getAlternates(page)).toEqual([])
  })
}

for (const { url, link, locale } of [
  { url: "/nao/existe", link: "Montar uma marmita", locale: "pt-BR" },
  { url: "/en/nada", link: "Build a lunchbox", locale: "en" },
] as const) {
  test(`the link of the 404 at ${url} opens the builder in ${locale}`, async ({ page }) => {
    const errors = collectBrowserErrors(page)
    await page.goto(url, { waitUntil: "networkidle" })
    await page.getByRole("link", { name: link }).click()
    await expect(page).toHaveURL(SCREENS[locale].builder.path)
    await expectScreen(page, locale, "builder")
    expect(errors).toEqual([])
  })
}

test("the switch is easy to touch and sits where the layout puts it", async ({ page }) => {
  await page.goto("/metas")
  await openMenu(page)
  for (const locale of LOCALES) {
    const { height } = await getBox(getLanguageLink(page, locale))
    expect(height).toBeGreaterThanOrEqual(44)
  }

  const languageSwitch = await getBox(page.getByRole("navigation", { name: "Idioma" }))
  if (isMobile(page.viewportSize())) {
    const lastPage = await getBox(getMenuLink(page, "pt-BR", "goals"))
    expect(languageSwitch.y).toBeGreaterThanOrEqual(lastPage.y + lastPage.height)
    return
  }

  const menu = await getBox(getMenu(page, "pt-BR"))
  const logo = await getBox(page.getByRole("link", { name: "pote." }))
  const shareRow = (a: typeof menu, b: typeof menu) => a.y < b.y + b.height && b.y < a.y + a.height
  expect(shareRow(languageSwitch, logo)).toBe(true)
  expect(shareRow(languageSwitch, menu)).toBe(true)
  expect(languageSwitch.x).toBeGreaterThanOrEqual(menu.x + menu.width)
})
