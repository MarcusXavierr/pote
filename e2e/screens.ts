import { expect, type Locator, type Page } from "@playwright/test"

export const LOCALES = ["pt-BR", "en"] as const
export type Locale = (typeof LOCALES)[number]

export const SCREEN_NAMES = ["builder", "lunchboxes", "goals"] as const
type ScreenName = (typeof SCREEN_NAMES)[number]

type Screen = {
  path: string
  link: string
  heading: string
  /** The first text of the page without JavaScript. */
  intro: string
  title: string
  description: string
}

export const SCREENS: Record<Locale, Record<ScreenName, Screen>> = {
  "pt-BR": {
    builder: {
      path: "/",
      link: "Montar",
      heading: "Seu pote de hoje",
      intro: "Seu pote está vazio. Busque um alimento pra começar.",
      title: "Pote · Monte sua marmita e veja as calorias",
      description:
        "Monte sua marmita escolhendo os ingredientes e os gramas, e veja calorias, proteína, carboidrato, gordura e fibra.",
    },
    lunchboxes: {
      path: "/marmitas",
      link: "Minhas marmitas",
      heading: "Minhas marmitas",
      intro: "As marmitas que você salvar aparecem aqui.",
      title: "Minhas marmitas · Pote",
      description: "As marmitas que você salvou, prontas pra usar de novo e ajustar os gramas.",
    },
    goals: {
      path: "/metas",
      link: "Metas",
      heading: "Suas metas",
      intro:
        "Diga quanto quer comer no dia. A gente sugere quanto vai em cada marmita. É uma sugestão, não um limite.",
      title: "Suas metas · Pote",
      description:
        "Defina quantas calorias e macros quer comer no dia e veja quanto vai em cada marmita.",
    },
  },
  en: {
    builder: {
      path: "/en",
      link: "Build",
      heading: "Your pot today",
      intro: "Your pot is empty. Search for a food to start.",
      title: "Pote · Build your lunchbox and see the calories",
      description:
        "Build your lunchbox by picking foods and grams, and see calories, protein, carbs, fat and fiber.",
    },
    lunchboxes: {
      path: "/en/lunchboxes",
      link: "My lunchboxes",
      heading: "My lunchboxes",
      intro: "The lunchboxes you save show up here.",
      title: "My lunchboxes · Pote",
      description: "The lunchboxes you saved, ready to use again and adjust.",
    },
    goals: {
      path: "/en/goals",
      link: "Goals",
      heading: "Your goals",
      intro:
        "Say how much you want to eat in a day. We suggest how much goes in each lunchbox. It's a suggestion, not a limit.",
      title: "Your goals · Pote",
      description:
        "Set how many calories and macros you want in a day and see how much goes in each lunchbox.",
    },
  },
}

const MENU_NAME: Record<Locale, string> = { "pt-BR": "Principal", en: "Main" }

export const getMenu = (page: Page, locale: Locale) =>
  page.getByRole("navigation", { name: MENU_NAME[locale], exact: true })

export const getMenuLink = (page: Page, locale: Locale, screen: ScreenName) =>
  getMenu(page, locale).getByRole("link", { name: SCREENS[locale][screen].link, exact: true })

export const getMenuButton = (page: Page) => page.getByRole("banner").getByRole("button")

/** Whether the menu button replaces the tabs at this size. */
export const isMobile = (viewport: { width: number } | null) => (viewport?.width ?? 1280) < 640

/** Opens the mobile menu. Does nothing on desktop, where the tabs are always visible. */
export async function openMenu(page: Page) {
  if (isMobile(page.viewportSize())) await getMenuButton(page).click()
}

export async function getBox(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error("the element is not on the screen")
  return box
}

/** Checks the page that is open. On mobile it also checks that the menu is closed. */
export async function expectScreen(page: Page, locale: Locale, screen: ScreenName) {
  const { link, heading, title } = SCREENS[locale][screen]
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading)
  if (isMobile(page.viewportSize())) {
    await expect(getMenuButton(page)).toHaveText(link)
    await expect(getMenu(page, locale)).toBeHidden()
  } else {
    await expect(getMenu(page, locale).locator('[aria-current="page"]')).toHaveText(link)
  }
  await expect(page).toHaveTitle(title)
  await expect(page.locator("html")).toHaveAttribute("lang", locale)
}

export function collectBrowserErrors(page: Page) {
  const errors: string[] = []
  page.on("pageerror", (error) => {
    // A click during a page transition cuts it short. The browser reports that as an error, the
    // router does not catch it, and the right page still opens.
    if (error.message.startsWith("Transition was skipped")) return
    errors.push(error.message)
  })
  return errors
}

export function countDocumentLoads(page: Page) {
  const loads = { count: 0 }
  page.on("request", (request) => {
    if (request.isNavigationRequest()) loads.count += 1
  })
  return loads
}
