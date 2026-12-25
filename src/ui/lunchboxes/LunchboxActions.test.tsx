import { describe, expect, onTestFinished, test, vi } from "vitest"
import { page, userEvent } from "vitest/browser"
import { DEFAULT_GOALS } from "../../core/domain/goals"
import type { LunchboxStore } from "../../core/ports/LunchboxStore"
import { m } from "../../paraglide/messages.js"
import { overwriteGetLocale } from "../../paraglide/runtime.js"
import type { Ports } from "../ports"
import { PotBuilder } from "../pot/PotBuilder"
import {
  add,
  createSaved,
  createStore,
  getGrams,
  getLock,
  getRemove,
  kcal,
  type,
  undo as undoPot,
  withGoals,
} from "../pot/testBuilder"
import { BEANS, CHICKEN, FOODS, GROUND_BEEF, LONG, OIL, RICE } from "../pot/testFoods"
import { renderWithPorts } from "../renderWithPorts"
import {
  afterPaint,
  createSlow,
  expectEasyToTouch,
  expectEnoughContrast,
  press,
  returnToTab,
} from "../testing"
import { LunchboxesPage } from "./LunchboxesPage"
import { createLunchbox, createLunchboxes, THREE_POT } from "./testLunchboxes"

const NOT_SAVED = "Não deu pra salvar. Tente de novo."

const cards = page.getByRole("article")
const getCard = (name: string) => page.getByRole("article", { name, exact: true })
const getUse = (name: string) => getCard(name).getByRole("button", { name: "Usar", exact: true })
const getMore = (name: string) => getCard(name).getByRole("button", { name: "Mais opções" })
const getItem = (item: string) =>
  page.getByRole("article").getByRole("button", { name: item, exact: true })
const status = page.getByRole("status").filter({ hasText: "excluída" })
const alert = page.getByRole("alert")
const pageTitle = page.getByRole("heading", { level: 1, name: "Minhas marmitas" })

const day = (date: number) => `2026-12-${String(date).padStart(2, "0")}T12:00:00.000Z`
const FIRST = createLunchbox({ id: "first", savedAt: day(20) })
const SECOND = createLunchbox({
  id: "second",
  name: "Peixe com legumes",
  meal: "dinner",
  savedAt: day(10),
  lastUsedAt: day(15),
})
const THIRD = createLunchbox({ id: "third", name: "Omelete", meal: "any", savedAt: day(5) })

const getNames = () =>
  [...document.querySelectorAll("li:not([inert]) article h2")].map((name) => name.textContent)
const expectNames = (...names: string[]) => expect.poll(getNames).toEqual(names)

const openPage = (lunchboxStore: LunchboxStore, ports: Partial<Ports> = {}) =>
  renderWithPorts(<LunchboxesPage />, {
    foodCatalog: { sources: [], load: async () => FOODS },
    lunchboxStore,
    ...ports,
  })

/** The builder and the page of the lunchboxes together, because a test has no page to go to. */
const openBoth = (lunchboxStore: LunchboxStore, ports: Partial<Ports> = {}) =>
  renderWithPorts(
    <>
      <PotBuilder />
      <LunchboxesPage />
    </>,
    { foodCatalog: { sources: [], load: async () => FOODS }, lunchboxStore, ...ports }
  )

async function choose(name: string, item: string) {
  await getMore(name).click()
  await getItem(item).click()
}

async function resize(width: number, height = 800) {
  const { innerWidth, innerHeight } = window
  onTestFinished(() => page.viewport(innerWidth, innerHeight))
  await page.viewport(width, height)
}

describe("Usar", () => {
  test("brings back what was saved, whatever the goals, and nothing of the other pot", async () => {
    const pot = {
      ...THREE_POT,
      foods: THREE_POT.foods.map((food) => ({
        ...food,
        grams: food.id === CHICKEN.id ? 0 : food.grams,
        locked: food.id === BEANS.id,
      })),
    }
    const store = createLunchboxes({ ...FIRST, pot })
    await openBoth(store, {
      potDraftStore: createStore(createSaved([[GROUND_BEEF, 300]])),
      ...withGoals({ ...DEFAULT_GOALS, split: { kind: "typed", lunch: 900, dinner: 900 } }),
    })
    await getLock(GROUND_BEEF).click()
    await expect.element(undoPot).toHaveAttribute("aria-disabled", "false")
    await getUse(FIRST.name).click()

    await expect.element(kcal).toHaveValue("560")
    await expect.element(getGrams(BEANS)).toHaveValue("136")
    await expect.element(getLock(BEANS)).toHaveAttribute("aria-pressed", "true")
    await expect.element(getGrams(RICE)).toHaveValue("243")
    await expect.element(getGrams(CHICKEN)).toHaveValue("0")
    await expect.element(getGrams(GROUND_BEEF)).not.toBeInTheDocument()
    await expect.element(undoPot).toHaveAttribute("aria-disabled", "true")
    await expect
      .element(page.getByRole("heading", { level: 1 }).first())
      .toHaveTextContent(FIRST.name)
    await expect.element(getCard(FIRST.name)).toMatchTextContent("Usada hoje")
    // Only the date of the last use: the pot of the screen is never written back.
    const [used] = store.saved
    expect(used?.lastUsedAt).not.toBeNull()
    expect(store.saved).toEqual([{ ...FIRST, pot, lastUsedAt: used?.lastUsedAt }])
  })

  test("an emptied pot still updates its lunchbox", async () => {
    const store = createLunchboxes(FIRST)
    await openBoth(store)
    await getUse(FIRST.name).click()
    for (const food of FOODS.slice(0, 3)) await getRemove(food).click()
    await add(GROUND_BEEF, RICE)
    await expect.element(getGrams(GROUND_BEEF)).toHaveValue("138")
    await expect.element(getGrams(RICE)).toHaveValue("209")
    await page.getByRole("button", { name: "Atualizar marmita" }).click()
    const dialog = page.getByRole("dialog", { name: "Atualizar marmita" })
    await dialog.getByRole("button", { name: "Atualizar marmita" }).click()
    await expect.poll(() => store.saved[0]?.pot.foods.length).toBe(2)
    expect(store.saved).toHaveLength(1)
    expect(store.saved[0]).toMatchObject({ id: "first", name: FIRST.name, savedAt: FIRST.savedAt })
    expect(store.saved[0]?.pot.foods.map(({ id }) => id)).toEqual([RICE.id, GROUND_BEEF.id])
  })

  test("opens the pot even when the browser refuses to save", async () => {
    await openBoth({
      ...createLunchboxes(FIRST),
      change: () => Promise.reject(new Error("full")),
    })
    await getUse(FIRST.name).click()
    await expect.element(getGrams(RICE)).toHaveValue("243")
    await expect.element(alert).not.toBeInTheDocument()
  })

  test("waits for the foods", async () => {
    const foods = createSlow<typeof FOODS>()
    await openPage(createLunchboxes(FIRST), {
      foodCatalog: { sources: [], load: () => foods.promise },
    })
    await expect.element(getUse(FIRST.name)).toBeDisabled()
    foods.finish(FOODS)
    await expect.element(getUse(FIRST.name)).toBeEnabled()
  })
})

test("Nova marmita gives an empty pot from no lunchbox, at the suggested calories", async () => {
  await openBoth(createLunchboxes(FIRST))
  await getUse(FIRST.name).click()
  await expect.element(kcal).toHaveValue("560")
  await page.getByRole("button", { name: "Nova marmita" }).click()
  await expect.element(kcal).toHaveValue("650")
  await expect.element(page.getByText("Seu pote de hoje")).toBeVisible()
  await expect.element(undoPot).toHaveAttribute("aria-disabled", "true")
  await expect.element(page.getByRole("button", { name: "Salvar marmita" })).toBeVisible()
})

const settle = () =>
  Promise.allSettled(document.getAnimations().map((animation) => animation.finished))

describe("the menu", () => {
  test("opens with the keyboard, goes with Tab, and Esc closes it", async () => {
    await openPage(createLunchboxes(FIRST, SECOND))
    await expect.element(getMore(FIRST.name)).toBeVisible()
    getMore(FIRST.name).element().focus()
    await userEvent.keyboard("{Enter}")
    await expect.element(getItem("Renomear")).toBeVisible()
    for (const item of ["Renomear", "Duplicar", "Excluir"]) {
      await userEvent.keyboard("{Tab}")
      await expect.element(getItem(item)).toHaveFocus()
    }
    await userEvent.keyboard("{Escape}")
    await expect.element(getItem("Renomear")).not.toBeInTheDocument()
    await expect.element(getMore(FIRST.name)).toHaveFocus()
  })

  test("stays open when only the height changes, as with the bar of a phone's browser", async () => {
    await resize(360, 800)
    await openPage(createLunchboxes(FIRST))
    await getMore(FIRST.name).click()
    await expect.element(getItem("Excluir")).toBeVisible()
    await page.viewport(360, 740)
    await afterPaint()
    await expect.element(getItem("Excluir")).toBeVisible()
    await page.viewport(400, 740)
    await expect.element(getItem("Excluir")).not.toBeInTheDocument()
  })

  test("closes with a tap outside, and does nothing", async () => {
    await openPage(createLunchboxes(FIRST))
    await getMore(FIRST.name).click()
    await expect.element(getItem("Excluir")).toBeVisible()
    expectEasyToTouch([getItem("Renomear"), getItem("Duplicar"), getItem("Excluir")])
    await expectEnoughContrast(getItem("Excluir").element().closest("[popover]") ?? undefined)
    await pageTitle.click()
    await expect.element(getItem("Excluir")).not.toBeInTheDocument()
    await expectNames(FIRST.name)
  })

  for (const [width, height] of [
    [360, 800],
    [320, 568],
    [1440, 900],
  ] as const) {
    test(`opens below the button, whole and with the name in sight, at ${width}px`, async () => {
      await resize(width, height)
      const others = ["b", "c", "d", "e", "f"].map((id) => ({ ...FIRST, id, name: id }))
      await openPage(createLunchboxes(...others, { ...FIRST, savedAt: day(1) }))
      for (const [name, block] of [
        ["b", "start"],
        ["c", "end"],
        // The last one, with little page left below it.
        [FIRST.name, "end"],
      ] as const) {
        const more = getMore(name)
        await expect.element(more).toBeVisible()
        more.element().scrollIntoView({ block })
        press(more)
        const menu = getItem("Renomear").element().closest<HTMLElement>("[popover]")
        if (!menu) throw new Error("the menu is not open")
        // The page can end at a part of a pixel.
        await expect.element(menu).toBeInViewport({ ratio: 0.99 })
        await settle()
        const [menuBox, buttonBox] = [menu, more.element()].map((part) =>
          part.getBoundingClientRect()
        )
        if (!menuBox || !buttonBox) throw new Error("a part is missing")
        expect(menuBox.right).toBeCloseTo(buttonBox.right, 0)
        expect(menuBox.top - buttonBox.bottom).toBeCloseTo(8, 0)
        // A toast goes there: a second tap on "Excluir" would press its "Desfazer".
        if (name === "c") {
          await expect
            .poll(() => window.innerHeight - menu.getBoundingClientRect().bottom)
            .toBeGreaterThan(90)
        }
        const title = getCard(name).getByRole("heading")
        if (block === "end") await expect.element(title).toBeInViewport({ ratio: 1 })
        await userEvent.keyboard("{Escape}")
      }
    })
  }
})

describe("Renomear", () => {
  const dialog = page.getByRole("dialog", { name: "Renomear marmita" })
  const name = dialog.getByRole("textbox", { name: "Nome da marmita" })
  const rename = dialog.getByRole("button", { name: "Renomear", exact: true })

  test("changes only the name, and the title of a pot that came from it", async () => {
    const store = createLunchboxes(SECOND, FIRST)
    await openBoth(store, {
      potDraftStore: createStore({ ...THREE_POT, lunchboxId: "second" }),
    })
    await choose(SECOND.name, "Renomear")
    await expect.element(name).toHaveFocus()
    await expect.element(name).toHaveValue(SECOND.name)
    await userEvent.keyboard(" da feira")
    await userEvent.keyboard("{Enter}")
    await expect.element(dialog).not.toBeInTheDocument()
    await expectNames(FIRST.name, "Peixe com legumes da feira")
    await expect.element(getMore("Peixe com legumes da feira")).toHaveFocus()
    await expect
      .element(page.getByRole("heading", { level: 1 }).first())
      .toHaveTextContent("Peixe com legumes da feira")
    expect(store.saved).toEqual([{ ...SECOND, name: "Peixe com legumes da feira" }, FIRST])
  })

  test("asks for a name, and Esc changes nothing", async () => {
    const store = createLunchboxes(FIRST)
    await openPage(store)
    await choose(FIRST.name, "Renomear")
    await name.fill("  ")
    await rename.click()
    await expect.element(name).toHaveAccessibleDescription("Dê um nome pra marmita.")
    await expect.element(name).toHaveFocus()
    expectEasyToTouch([name, rename])
    await expectEnoughContrast()
    await userEvent.keyboard("{Escape}")
    await expect.element(dialog).not.toBeInTheDocument()
    await expect.element(getMore(FIRST.name)).toHaveFocus()
    expect(store.saved).toEqual([FIRST])
  })

  test("closes when another tab deleted it, and the card is gone", async () => {
    const store = createLunchboxes(FIRST, SECOND)
    await openPage(store)
    await choose(FIRST.name, "Renomear")
    await expect.element(dialog).toBeVisible()
    await store.remove(FIRST)
    await rename.click()
    await expect.element(dialog).not.toBeInTheDocument()
    await expectNames(SECOND.name)
    await expect.element(pageTitle).toHaveFocus()
  })

  for (const [problem, change, message] of [
    ["the browser refuses", () => Promise.reject(new Error("full")), NOT_SAVED],
    [
      "the list cannot be read",
      async () => "unreadable" as const,
      "Não deu pra ler suas marmitas salvas. Recarregue a página e tente de novo.",
    ],
  ] as const) {
    test(`stays open when ${problem}`, async () => {
      await openPage({ ...createLunchboxes(FIRST), change })
      await choose(FIRST.name, "Renomear")
      await name.fill("Outro nome")
      await rename.click()
      await expect.element(alert).toMatchTextContent(message)
      await expect.element(name).toHaveValue("Outro nome")
    })
  }
})

describe("Duplicar", () => {
  test("puts a copy first, with the focus, and without the mark of a new one", async () => {
    const store = createLunchboxes(FIRST, SECOND)
    await openPage(store)
    await choose(SECOND.name, "Duplicar")
    await expectNames("Peixe com legumes (cópia)", FIRST.name, SECOND.name)
    const copy = getCard("Peixe com legumes (cópia)")
    await expect.element(copy).toHaveFocus()
    await expect.element(copy).toBeInViewport()
    await expect.element(copy).toMatchTextContent("Salva hoje")
    await expect.element(copy).toMatchTextContent("Janta")
    await expect.element(copy.getByText("Nova", { exact: true })).not.toBeInTheDocument()
    expect(store.saved).toHaveLength(3)
    const saved = store.saved.find(({ name }) => name.endsWith("(cópia)"))
    expect(saved?.pot).toEqual(SECOND.pot)
    expect(saved?.id).not.toBe("second")
  })

  test("scrolls only when the copy is out of sight", async () => {
    // So short that the copy, first in the list, is below the middle.
    await resize(360, 480)
    const others = ["a", "b", "c", "d", "e"].map((id) => ({ ...FIRST, id, name: id }))
    await openPage(createLunchboxes(...others))
    // A click of the test would scroll by itself.
    for (const button of [getMore("a"), getItem("Duplicar")]) {
      await expect.element(button).toBeVisible()
      button.element().dispatchEvent(new MouseEvent("click", { bubbles: true }))
    }
    await expect.element(getCard("a (cópia)")).toHaveFocus()
    expect(window.scrollY).toBe(0)
    await choose("e", "Duplicar")
    await expect.element(getCard("e (cópia)")).toHaveFocus()
    await expect.element(getCard("e (cópia)")).toBeInViewport({ ratio: 1 })
  })

  test("a copy that the search hides does not take the focus from it later", async () => {
    const long = { ...FIRST, name: `${"a".repeat(54)} arroz` }
    const store = createLunchboxes(long)
    await openPage(store)
    const search = page.getByRole("searchbox")
    await search.fill("arroz")
    await choose(long.name, "Duplicar")
    await expect.element(page.getByText(/^2 salvas/)).toBeVisible()
    await expectNames(long.name)
    await search.fill("")
    await expect.element(cards).toHaveLength(2)
    await expect.element(search).toHaveFocus()
  })

  test("cuts a long name so that the copy fits", async () => {
    const long = { ...FIRST, name: "a".repeat(60) }
    await openPage(createLunchboxes(long))
    await choose(long.name, "Duplicar")
    await expectNames(`${"a".repeat(52)} (cópia)`, long.name)
  })

  test("says when the browser refuses", async () => {
    await openPage({
      ...createLunchboxes(FIRST),
      save: () => Promise.reject(new Error("full")),
    })
    await choose(FIRST.name, "Duplicar")
    await expect.element(alert).toMatchTextContent(NOT_SAVED)
    await expectNames(FIRST.name)
  })
})

const read = async (store: LunchboxStore) =>
  (await store.read()).lunchboxes.toSorted((a, b) => a.id.localeCompare(b.id))

describe("Excluir", () => {
  const undo = status.getByRole("button", { name: "Desfazer" })

  test("three in a row are one toast, and Desfazer brings the three back as they were", async () => {
    const store = createLunchboxes(THIRD, FIRST, SECOND)
    await openPage(store)
    await choose(FIRST.name, "Excluir")
    await expect.element(status).toMatchTextContent("Marmita excluída.")
    await expect.element(getCard(SECOND.name)).toHaveFocus()
    await choose(THIRD.name, "Excluir")
    await expect.element(status).toMatchTextContent("2 marmitas excluídas.")
    await expect.element(getCard(SECOND.name)).toHaveFocus()
    await choose(SECOND.name, "Excluir")
    await expect.element(status).toMatchTextContent("3 marmitas excluídas.")
    await expect.element(page.getByText("Nenhuma marmita salva ainda.")).toBeVisible()
    await expect.element(pageTitle).toHaveFocus()
    expect(store.saved).toEqual([])

    await undo.click()
    await expectNames(FIRST.name, SECOND.name, THIRD.name)
    await expect.element(status).not.toBeInTheDocument()
    await expect.element(pageTitle).toHaveFocus()
    expect(await read(store)).toEqual([FIRST, SECOND, THIRD])
  })

  /** Deletes the first one and, in the very moment in which its card starts to leave, does something. */
  async function deleteFirstAnd(act: () => void) {
    const moment = new Promise<void>((resolve) => {
      const observer = new MutationObserver(() => {
        if (!document.querySelector("li[inert]")) return
        observer.disconnect()
        act()
        resolve()
      })
      observer.observe(document.body, { subtree: true, childList: true, attributes: true })
    })
    await choose(FIRST.name, "Excluir")
    await moment
    await expect.element(status).toBeVisible()
  }

  test("a second tap that falls on another card while it slides does not open it", async () => {
    const store = createLunchboxes(FIRST, SECOND)
    await openPage(store)
    await expect.element(getUse(SECOND.name)).toBeEnabled()
    const use = getUse(SECOND.name).element()
    const tap = () => use.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }))
    await deleteFirstAnd(tap)
    expect(store.saved).toEqual([SECOND])
    // After that, it opens as always.
    await expect
      .poll(() => {
        tap()
        return store.saved[0]?.lastUsedAt
      })
      .not.toBe(SECOND.lastUsedAt)
  })

  test("the keyboard opens another card even while it slides", async () => {
    const store = createLunchboxes(FIRST, SECOND)
    await openPage(store)
    await expect.element(getUse(SECOND.name)).toBeEnabled()
    const use = getUse(SECOND.name)
    // As Enter and screen readers do, without a pointer.
    await deleteFirstAnd(() => press(use))
    await expect.poll(() => store.saved[0]?.lastUsedAt).not.toBe(SECOND.lastUsedAt)
  })

  test("Desfazer inside a dialog leaves the focus in it", async () => {
    await openPage(createLunchboxes(FIRST, SECOND))
    await choose(FIRST.name, "Excluir")
    await choose(SECOND.name, "Renomear")
    const dialog = page.getByRole("dialog", { name: "Renomear marmita" })
    await dialog.getByRole("button", { name: "Desfazer" }).click()
    await expectNames(FIRST.name, SECOND.name)
    await expect.element(dialog.getByRole("button", { name: "Fechar" })).toHaveFocus()
  })

  test("after the toast closed, the next one counts from one", async () => {
    const store = createLunchboxes(FIRST, SECOND)
    await openPage(store)
    await choose(FIRST.name, "Excluir")
    await status.getByRole("button", { name: "Fechar" }).click()
    await choose(SECOND.name, "Excluir")
    await expect.element(status).toMatchTextContent("Marmita excluída.")
    await undo.click()
    await expectNames(SECOND.name)
    expect(store.saved).toEqual([SECOND])
  })

  test("the pot of a deleted one can be saved as new, and Desfazer links it again", async () => {
    await openBoth(createLunchboxes(FIRST), {
      potDraftStore: createStore({ ...THREE_POT, lunchboxId: "first" }),
    })
    const title = page.getByRole("heading", { level: 1 }).first()
    await expect.element(title).toHaveTextContent(FIRST.name)
    await choose(FIRST.name, "Excluir")
    await expect.element(title).toHaveTextContent("Seu pote de hoje")
    await expect.element(page.getByRole("button", { name: "Salvar marmita" })).toBeVisible()
    await undo.click()
    await expect.element(title).toHaveTextContent(FIRST.name)
  })

  test("an error in the pot does not take the way back", async () => {
    await openBoth(createLunchboxes(FIRST, SECOND), {
      potDraftStore: createStore(createSaved([[OIL, 50]])),
    })
    await choose(FIRST.name, "Excluir")
    await expect.element(undo).toBeVisible()
    await type(getGrams(OIL), "0")
    await expect.element(alert).toMatchTextContent("pelo menos um alimento")
    await alert.getByRole("button", { name: "Fechar" }).click()
    await undo.click()
    await expectNames(FIRST.name, SECOND.name)
  })

  test("one that cannot be deleted stays, and says so", async () => {
    await openPage({
      ...createLunchboxes(FIRST),
      remove: () => Promise.reject(new Error("full")),
    })
    await choose(FIRST.name, "Excluir")
    await expect.element(alert).toMatchTextContent(NOT_SAVED)
    await expectNames(FIRST.name)
  })

  test("a refused Desfazer can be tried again, and loses none", async () => {
    const store = createLunchboxes(FIRST, SECOND)
    const disk = { full: false }
    await openPage({
      ...store,
      remove: async (lunchbox) => {
        const putBack = await store.remove(lunchbox)
        if (putBack === "unreadable") return putBack
        return () => (disk.full ? Promise.reject(new Error("full")) : putBack())
      },
    })
    await choose(FIRST.name, "Excluir")
    await expect.element(status).toMatchTextContent("Marmita excluída.")
    disk.full = true
    await undo.click()
    await expect.element(alert).toMatchTextContent(NOT_SAVED)
    // Another one deleted now joins it.
    await choose(SECOND.name, "Excluir")
    await expect.element(status).toMatchTextContent("2 marmitas excluídas.")
    await undo.click()
    await expect.element(alert).toMatchTextContent(NOT_SAVED)
    disk.full = false
    await alert.getByRole("button", { name: "Desfazer" }).click()
    await expectNames(FIRST.name, SECOND.name)
  })
})

test("coming back to the tab the day after says that it was yesterday", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 25, 23, 50) })
  onTestFinished(() => void vi.useRealTimers())
  await openPage(createLunchboxes({ ...FIRST, lastUsedAt: new Date().toISOString() }))
  // The foods arrive later, and would show the date again by themselves.
  await expect.element(getUse(FIRST.name)).toBeEnabled()
  await expect.element(getCard(FIRST.name)).toMatchTextContent("Usada hoje")
  vi.setSystemTime(new Date(2026, 11, 26, 0, 10))
  returnToTab()
  await expect.element(getCard(FIRST.name)).toMatchTextContent("Usada ontem")
})

const middle = ({ top, height }: DOMRect) => top + height / 2

describe("the last line of a card", () => {
  for (const locale of ["pt-BR", "en"] as const) {
    for (const width of [320, 360, 390]) {
      test(`has the date, Usar and the menu side by side at ${width}px (${locale})`, async () => {
        onTestFinished(() => overwriteGetLocale(() => "pt-BR"))
        overwriteGetLocale(() => locale)
        // The page has 16px at each side, and here there are 24.
        await resize(width + 16)
        const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString()
        await openPage(
          createLunchboxes({
            ...FIRST,
            lastUsedAt: tenDaysAgo,
            pot: createSaved([
              [LONG, 10],
              [RICE, 200],
            ]),
          })
        )
        const use = cards.getByRole("button", { name: m.lunchbox_use(), exact: true })
        await expect.element(use).toBeEnabled()
        const date = cards.getByRole("time")
        await expect.element(date).toHaveTextContent(m.lunchbox_used({ when: m.age_last_week() }))
        const more = cards.getByRole("button", { name: m.lunchbox_more() })
        expectEasyToTouch([use, more])
        const [dateBox, useBox, moreBox] = [date, use, more].map((part) =>
          part.element().getBoundingClientRect()
        )
        if (!dateBox || !useBox || !moreBox) throw new Error("a part is missing")
        expect(middle(dateBox)).toBeCloseTo(middle(useBox), 0)
        expect(middle(moreBox)).toBeCloseTo(middle(useBox), 0)
        expect(dateBox.right).toBeLessThanOrEqual(useBox.left - 8)
        expect(useBox.right).toBeLessThanOrEqual(moreBox.left)
        expect(dateBox.height).toBeLessThan(width === 320 ? 36 : 20)
        expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width + 16)
      })
    }
  }
})
