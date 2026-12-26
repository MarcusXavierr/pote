import { expect, type Page, test } from "@playwright/test"
import {
  collectBrowserErrors,
  countDocumentLoads,
  expectScreen,
  getMenuLink,
  openMenu,
  SCREENS,
} from "./screens"

declare global {
  interface Window {
    /** What these tests watch in the page. */
    seen: Set<string>
    sawNotice: boolean
    transitions: number
  }
}

const FOODS = {
  chicken: "Peito de frango sem pele, grelhado",
  rice: "Arroz branco, cozido",
  beans: "Feijão carioca, cozido",
  broccoli: "Brócolis, cozido",
  carrot: "Cenoura, cozida",
}
const LINK = "560.t410-148.t3-100.t561-199.t100-80.t109-80"
const LINK_GRAMS = ["148", "100", "199", "80", "80"]

const getGrams = (page: Page, food: keyof typeof FOODS) =>
  page.getByRole("textbox", { name: `Gramas de ${FOODS[food]}`, exact: true })
const getAllGrams = (page: Page) => page.locator("[data-food] input")
const getKcal = (page: Page) => page.getByRole("textbox", { name: "Calorias do pote" })
const getProtein = (page: Page) => page.getByRole("definition").first()
const getLock = (page: Page, food: keyof typeof FOODS) =>
  page.getByRole("button", { name: `Fixo: ${FOODS[food]}` })
const getMore = (page: Page) =>
  page.getByRole("button", { name: `Mais 5 g de ${FOODS.rice}`, exact: true })
const getLess = (page: Page) =>
  page.getByRole("button", { name: `Menos 5 g de ${FOODS.rice}`, exact: true })

async function expectGrams(page: Page, grams: string[]) {
  await expect(getAllGrams(page)).toHaveCount(grams.length)
  for (const [index, value] of grams.entries()) {
    await expect(getAllGrams(page).nth(index)).toHaveValue(value)
  }
}

const item = (id: string, grams: number, locked = false) => ({
  id,
  grams,
  locked,
  moved: false,
  base: grams,
})
/** The person's own pot, with the chicken locked. */
const DRAFT = JSON.stringify({
  version: 1,
  data: {
    kcal: 650,
    kcalTyped: false,
    proteinPerKcal: 0.075,
    foods: [item("taco:3", 353.4), item("taco:410", 124.6, true)],
  },
})
const OWN_LINK = "650.t3-353.t410-125"

const readDraft = (page: Page) => page.evaluate(() => localStorage.getItem("pote:draft"))

/** Writes on a page that never uses the draft. */
async function saveDraft(page: Page, draft = DRAFT) {
  await page.goto("/favicon.svg")
  await page.evaluate((text) => localStorage.setItem("pote:draft", text), draft)
}

async function expectOwn(page: Page) {
  await expectGrams(page, ["353", "125"])
  await expect(getLock(page, "chicken")).toHaveAttribute("aria-pressed", "true")
}

async function openFromMenu(page: Page, screen: "builder" | "goals") {
  await openMenu(page)
  await getMenuLink(page, "pt-BR", screen).click()
  await expectScreen(page, "pt-BR", screen)
}

/** Watches every frame, from the first one, for the notice that the goals are the default ones. */
const watchNotice = (page: Page) =>
  page.addInitScript(() => {
    window.sawNotice = false
    const look = () => {
      window.sawNotice ||= /Mudar metas|meta padrão/.test(document.documentElement.textContent)
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
const sawNotice = (page: Page) => page.evaluate(() => window.sawNotice)

test("a link shares the pot, and the address of the changed one shares it again", async ({
  page,
  browser,
  baseURL,
}) => {
  const errors = collectBrowserErrors(page)
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text())
  })
  await saveDraft(page)
  await page.evaluate(() =>
    localStorage.setItem(
      "pote:goals",
      JSON.stringify({
        version: 1,
        data: {
          dailyKcal: 2500,
          split: { kind: "suggested", meals: "both" },
          macros: { kind: "preset", preset: "moreProtein" },
          fiber: { kind: "suggested" },
        },
      })
    )
  )
  // Every text that the calories and the list ever had, from the first moment.
  await page.addInitScript(() => {
    const seen = new Set<string>()
    window.seen = seen
    const look = () => {
      for (const { value } of document.querySelectorAll<HTMLInputElement>(
        "main input[inputmode]"
      )) {
        seen.add(value)
      }
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  await watchNotice(page)
  const response = await page.goto(`/?m=${LINK}`)
  expect(await response?.text()).not.toMatch(/Mudar metas|meta padrão/)
  await expect(getKcal(page)).toHaveValue("560")
  await expectGrams(page, LINK_GRAMS)
  const seen = await page.evaluate(() => [...window.seen])
  expect(seen).toContain("560")
  // The draft, and the calories of an empty pot.
  for (const other of ["353", "125", "650", "775"]) expect(seen).not.toContain(other)
  await expect(getProtein(page)).toContainText("de ~56 g")
  expect(await sawNotice(page)).toBe(false)

  await page.reload()
  await expectGrams(page, LINK_GRAMS)
  await expect(page).toHaveURL(`/?m=${LINK}`)
  await getGrams(page, "rice").fill("150")
  await getGrams(page, "rice").press("Enter")
  const changed = "/?m=560.t410-124.t3-150.t561-167.t100-80.t109-80"
  await expect(page).toHaveURL(changed)
  expect(await sawNotice(page)).toBe(false)

  const context = await browser.newContext({ baseURL })
  const friend = await context.newPage()
  await watchNotice(friend)
  await friend.goto(changed)
  await expectGrams(friend, ["124", "150", "167", "80", "80"])
  await expect(getKcal(friend)).toHaveValue("560")
  // The friend has no goals, so the pot is next to the default ones.
  await expect(getProtein(friend)).toContainText("de ~42 g")
  await expect(friend.locator("[data-bar]")).toHaveCount(4)
  await expect(friend.getByText(/^Usando a meta padrão de 2100\s*kcal por dia\./)).toBeVisible()
  // The same watcher does see it here.
  expect(await sawNotice(friend)).toBe(true)
  await context.close()
  expect(errors).toEqual([])
})

test("looking at a link changes nothing of the person's own", async ({ page }) => {
  const errors = collectBrowserErrors(page)
  await saveDraft(page)
  await page.goto(`/?m=${LINK}`)
  await expectGrams(page, LINK_GRAMS)
  expect(await readDraft(page)).toBe(DRAFT)

  await openFromMenu(page, "builder")
  await expectOwn(page)
  await expect(page).toHaveURL(`/?m=${OWN_LINK}`)
  await page.goBack()
  await expectGrams(page, LINK_GRAMS)
  await expect(page).toHaveURL(`/?m=${LINK}`)

  await openFromMenu(page, "goals")
  await openFromMenu(page, "builder")
  await expectOwn(page)
  await page.goBack()
  await expect(page).toHaveURL(SCREENS["pt-BR"].goals.path)
  await page.goBack()
  await expectGrams(page, LINK_GRAMS)
  expect(await readDraft(page)).toBe(DRAFT)

  await page.goto("/")
  await expectOwn(page)
  expect(await readDraft(page)).toBe(DRAFT)
  expect(errors).toEqual([])
})

test("the address follows many fast changes without a new entry, a scroll or an error", async ({
  page,
}) => {
  const errors = collectBrowserErrors(page)
  const documentLoads = countDocumentLoads(page)
  // What Safari does.
  await page.addInitScript(() => {
    const times: number[] = []
    window.transitions = 0
    for (const name of ["pushState", "replaceState"] as const) {
      const original = history[name].bind(history)
      history[name] = (...args) => {
        const now = performance.now()
        times.push(now)
        if (times.filter((time) => now - time < 30_000).length > 100) {
          throw new DOMException("too many", "SecurityError")
        }
        original(...args)
      }
    }
    const start = document.startViewTransition.bind(document)
    document.startViewTransition = (...args) => {
      window.transitions += 1
      return start(...args)
    }
  })
  await saveDraft(page)
  await page.goto(SCREENS["pt-BR"].goals.path)
  documentLoads.count = 0
  await openFromMenu(page, "builder")
  await expect(page).toHaveURL(`/?m=${OWN_LINK}`)
  await getLock(page, "chicken").click()

  await getMore(page).scrollIntoViewIfNeeded()
  const measure = () =>
    page.evaluate(() => ({
      entries: history.length,
      scroll: window.scrollY,
      transitions: window.transitions,
    }))
  const before = await measure()
  for (const button of [getLess(page), getMore(page)]) {
    await button.evaluate(async (element: HTMLElement) => {
      for (let tap = 0; tap < 60; tap++) {
        element.click()
        await new Promise((resolve) => requestAnimationFrame(resolve))
      }
    })
  }
  await getLess(page).click()
  const [rice, chicken] = await Promise.all([
    getGrams(page, "rice").inputValue(),
    getGrams(page, "chicken").inputValue(),
  ])
  await expect(page).toHaveURL(`/?m=650.t3-${rice}.t410-${chicken}`)
  expect(await measure()).toEqual(before)
  expect(documentLoads.count).toBe(0)

  // The pot is already open, so its link adds no entry either.
  await openFromMenu(page, "builder")
  await expect(page).toHaveURL(`/?m=650.t3-${rice}.t410-${chicken}`)
  expect((await measure()).entries).toBe(before.entries)

  await openFromMenu(page, "goals")
  await expect(page).toHaveURL(SCREENS["pt-BR"].goals.path)
  await page.goBack()
  await expect(getGrams(page, "rice")).toHaveValue(rice)
  // In one step.
  await page.goBack()
  await expect(page).toHaveURL(SCREENS["pt-BR"].goals.path)
  await expectScreen(page, "pt-BR", "goals")
  expect(errors).toEqual([])
})

test("an own tab opened again shows the newest pot, which another tab saved", async ({
  page,
  context,
}) => {
  await saveDraft(page)
  await page.goto("/")
  await expect(page).toHaveURL(`/?m=${OWN_LINK}`)
  const other = await context.newPage()
  await other.goto("/")
  await getGrams(other, "rice").waitFor()
  await getLock(other, "chicken").click()
  await getGrams(other, "rice").fill("300")
  await getGrams(other, "rice").press("Enter")
  await getLock(other, "rice").click()
  await expect(other).toHaveURL("/?m=650.t3-300.t410-167")
  await other.close()

  await page.reload()
  await expectGrams(page, ["300", "167"])
  await expect(getLock(page, "rice")).toHaveAttribute("aria-pressed", "true")
  await expect(page).toHaveURL("/?m=650.t3-300.t410-167")
})

test("the other language keeps a link a link, and the person's own pot their own", async ({
  page,
}) => {
  const errors = collectBrowserErrors(page)
  const english = page.getByRole("link", { name: "English", exact: true })
  const lock = page.getByRole("button", { name: "Locked: Chicken breast without skin, grilled" })
  await saveDraft(page)
  await page.goto(`/?m=${LINK}`)
  await expectGrams(page, LINK_GRAMS)
  await openMenu(page)
  await english.click()
  await expect(page).toHaveURL(`/en?m=${LINK}`)
  await expectGrams(page, LINK_GRAMS)
  expect(await readDraft(page)).toBe(DRAFT)
  await page.goBack()
  await expectGrams(page, LINK_GRAMS)

  await page.goto("/")
  await expectOwn(page)
  await expect(page).toHaveURL(`/?m=${OWN_LINK}`)
  await openMenu(page)
  await english.click()
  await expect(page).toHaveURL(`/en?m=${OWN_LINK}`)
  await expect(lock).toHaveAttribute("aria-pressed", "true")
  // Locks are only in the draft, so this pot is not the one of the address.
  await lock.click()
  await expect(lock).toHaveAttribute("aria-pressed", "false")
  await page.goBack()
  await expect(page).toHaveURL(`/?m=${OWN_LINK}`)
  await expectGrams(page, ["353", "125"])
  await expect(getLock(page, "chicken")).toHaveAttribute("aria-pressed", "false")

  // The address does not have this change yet when the other language opens.
  await page.evaluate(async (rice) => {
    for (const label of [`Menos 5 g de ${rice}`, `Fixo: ${rice}`]) {
      document.querySelector<HTMLElement>(`[aria-label="${label}"]`)?.click()
      await new Promise((resolve) => requestAnimationFrame(resolve))
    }
    document.querySelector<HTMLElement>('a[hreflang="en"]')?.click()
  }, FOODS.rice)
  await expect(page).toHaveURL(/^[^?]*\/en\?m=650\.t3-348\./)
  await expect(page.locator("[data-food] input").first()).toHaveValue("348")
  await expect(
    page.getByRole("button", { name: "Locked: White rice, cooked", exact: true })
  ).toHaveAttribute("aria-pressed", "true")
  expect(errors).toEqual([])
})
