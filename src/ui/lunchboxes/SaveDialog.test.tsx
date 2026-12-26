import { describe, expect, onTestFinished, test } from "vitest"
import { page, userEvent } from "vitest/browser"
import { DEFAULT_GOALS } from "../../core/domain/goals"
import type { Lunchbox } from "../../core/domain/lunchbox"
import type { Ports } from "../ports"
import {
  createSaved,
  createStore,
  getGrams,
  getLock,
  kcal,
  toast,
  type,
  undo,
  withGoals,
} from "../pot/testBuilder"
import { PotBuilder } from "../pot/PotBuilder"
import { BEANS, CHICKEN, FOODS, RICE } from "../pot/testFoods"
import { renderWithPorts } from "../renderWithPorts"
import {
  createSlow,
  expectEasyToTouch,
  expectEnoughContrast,
  holdClosing,
  press,
  returnToTab,
} from "../testing"
import { LunchboxesPage } from "./LunchboxesPage"
import { createLunchbox, createLunchboxes, THREE_POT } from "./testLunchboxes"

const MISSING = "Dê um nome pra marmita."
const NOT_SAVED = "Não deu pra salvar. Tente de novo."

const openButton = page.getByRole("region", { name: "Calorias do pote" }).getByRole("button", {
  name: "Salvar marmita",
  exact: true,
})
const dialog = page.getByRole("dialog", { name: "Salvar marmita" })
const name = dialog.getByRole("textbox", { name: "Nome da marmita" })
const save = dialog.getByRole("button", { name: "Salvar marmita", exact: true })
const closeButton = dialog.getByRole("button", { name: "Fechar", exact: true }).first()
const cards = page.getByRole("article")
const title = page.getByRole("heading", { level: 1 }).first()
const updateButton = page
  .getByRole("region", { name: "Calorias do pote" })
  .getByRole("button", { name: "Atualizar marmita", exact: true })
/** The toast that says that it was saved. */
const done = page.getByRole("status").filter({ hasText: /^Marmita (salva|atualizada)\./ })
const getMeal = (meal: string) => dialog.getByRole("radio", { name: meal, exact: true })

/** The builder with the three foods and, below it, the page of the saved ones. */
async function openSaveDialog(ports: Partial<Ports> = {}) {
  await renderWithPorts(
    <>
      <PotBuilder />
      <LunchboxesPage />
    </>,
    {
      foodCatalog: { sources: [], load: async () => FOODS },
      potDraftStore: createStore(THREE_POT),
      lunchboxStore: createLunchboxes(),
      ...ports,
    }
  )
  await openButton.click()
  await expect.element(dialog).toBeVisible()
}

async function resize(width: number, height: number) {
  const { innerWidth, innerHeight } = window
  onTestFinished(() => page.viewport(innerWidth, innerHeight))
  await page.viewport(width, height)
}

test("saves the name without the spaces, the meal and the exact pot", async () => {
  const lunchboxStore = createLunchboxes()
  await openSaveDialog({ lunchboxStore })
  await expect.element(name).toHaveFocus()
  await name.fill("  Frango com arroz ")
  await dialog.getByText("Qualquer uma", { exact: true }).click()
  await save.click()

  await expect.element(cards.getByRole("heading")).toHaveTextContent("Frango com arroz")
  await expect.element(cards).toMatchTextContent("Almoço ou janta")
  expect(lunchboxStore.saved).toHaveLength(1)
  const [lunchbox] = lunchboxStore.saved
  expect(lunchbox).toMatchObject({
    name: "Frango com arroz",
    meal: "any",
    lastUsedAt: null,
    pot: THREE_POT,
  })
  expect(Date.now() - Date.parse(lunchbox?.savedAt ?? "")).toBeLessThan(60_000)
})

describe("the same calories everywhere", () => {
  test("560 typed is 560 in the builder, the dialog and the card, and not the 561 of the grams", async () => {
    await openSaveDialog()
    await expect.element(kcal).toHaveValue("560")
    await expect.element(dialog.getByText("560", { exact: true })).toBeVisible()
    await expect.element(dialog.getByText("kcal · 471 g")).toBeVisible()
    for (const text of ["proteína 42 g", "carbo 87 g", "gordura 3,5 g", "fibra 15,4 g"]) {
      await expect.element(dialog).toMatchTextContent(text)
    }
    await name.fill("Frango")
    await save.click()
    await expect.element(cards).toMatchTextContent("560 kcal · 471 g")
  })

  test("foods that do not reach the 800 typed show the 561 that they have", async () => {
    const locked = {
      ...THREE_POT,
      foods: THREE_POT.foods.map((food) => ({ ...food, locked: true })),
    }
    await openSaveDialog({ potDraftStore: createStore({ ...locked, kcal: 800 }) })
    await expect.element(kcal).toHaveValue("800")
    await expect.element(dialog.getByText("561", { exact: true })).toBeVisible()
    await name.fill("Frango")
    await save.click()
    await expect.element(cards).toMatchTextContent("561 kcal · 471 g")
  })
})

test("lists every food with its whole name, in the order of the list, and those at 0 g", async () => {
  await openSaveDialog()
  await expect.element(dialog.getByRole("listitem").first()).toBeVisible()
  const lines = () =>
    dialog
      .getByRole("listitem")
      .elements()
      .map((line) => line.textContent)
  expect(lines()).toEqual([
    "Feijão carioca, cozido 136 g",
    "Arroz branco, cozido 243 g",
    "Peito de frango sem pele, grelhado 92 g",
  ])
  await closeButton.click()
  await expect.element(dialog).not.toBeInTheDocument()
  await type(getGrams(CHICKEN), "400")
  await openButton.click()
  await expect.element(dialog).toBeVisible()
  expect(lines()).toEqual([
    "Feijão carioca, cozido 0 g",
    "Arroz branco, cozido 0 g",
    "Peito de frango sem pele, grelhado 352 g",
  ])
})

describe("the meal it starts with", () => {
  const goals = { ...DEFAULT_GOALS, split: { kind: "typed", lunch: 700, dinner: 560 } } as const
  test("is dinner for the calories of dinner", async () => {
    await openSaveDialog(withGoals(goals))
    await expect.element(getMeal("Janta")).toBeChecked()
  })
  test("is lunch without goals", async () => {
    await openSaveDialog()
    await expect.element(getMeal("Almoço")).toBeChecked()
  })
})

describe("what cannot be saved loses nothing", () => {
  for (const typed of ["", "   "]) {
    test(`a name with ${typed.length} spaces and nothing else is missing`, async () => {
      const lunchboxStore = createLunchboxes()
      await openSaveDialog({ lunchboxStore })
      await name.fill(typed)
      await closeButton.hover()
      await save.click()
      await expect.element(name).toHaveAccessibleDescription(MISSING)
      await expect.element(name).toHaveAttribute("aria-invalid", "true")
      await expect.element(name).toHaveFocus()
      await expectEnoughContrast()
      expect(lunchboxStore.saved).toEqual([])

      await userEvent.type(name, "Frango")
      await expect.element(name).toHaveAttribute("aria-invalid", "false")
      await expect.element(name).not.toHaveAccessibleDescription(MISSING)
    })
  }

  test("the field stops at 60 characters", async () => {
    await openSaveDialog()
    await userEvent.type(name, "a".repeat(65))
    await expect.element(name).toHaveValue("a".repeat(60))
  })

  test("when the browser refuses, everything stays, and trying again saves one", async () => {
    const disk = { full: true }
    const store = createLunchboxes()
    await openSaveDialog({
      lunchboxStore: {
        ...store,
        save: (lunchbox: Lunchbox) =>
          disk.full ? Promise.reject(new Error("full")) : store.save(lunchbox),
      },
    })
    await name.fill("Frango")
    await dialog.getByText("Janta", { exact: true }).click()
    await save.click()
    await expect.element(toast).toMatchTextContent(NOT_SAVED)
    await toast.getByRole("button", { name: "Fechar" }).click()
    await expect.element(toast).not.toBeInTheDocument()
    await expect.element(name).toHaveValue("Frango")
    await expect.element(getMeal("Janta")).toBeChecked()
    await expect.element(kcal).toHaveValue("560")
    await expect.element(getGrams(CHICKEN)).toHaveValue("92")

    disk.full = false
    await save.click()
    await expect.element(cards).toBeVisible()
    expect(store.saved.map((lunchbox) => [lunchbox.name, lunchbox.meal])).toEqual([
      ["Frango", "dinner"],
    ])
  })

  test("when the stored list cannot be read, it asks to reload", async () => {
    await openSaveDialog({
      lunchboxStore: {
        ...createLunchboxes(),
        read: () => Promise.reject(new Error("broken")),
        save: async () => "unreadable",
      },
    })
    await name.fill("Frango")
    await save.click()
    await expect
      .element(toast)
      .toMatchTextContent(
        "Não deu pra ler suas marmitas salvas. Recarregue a página e tente de novo."
      )
    await expect.element(name).toHaveValue("Frango")
    await expect.element(kcal).toHaveValue("560")
  })
})

test("two fast tries save one", async () => {
  const store = createLunchboxes()
  const disk = createSlow<undefined>()
  await openSaveDialog({
    lunchboxStore: {
      ...store,
      save: async (lunchbox) => {
        await disk.promise
        return store.save(lunchbox)
      },
    },
  })
  await name.fill("Frango")
  await userEvent.keyboard("{Enter}{Enter}")
  disk.finish(undefined)
  await expect.element(cards).toBeVisible()
  await expect.element(undo).toHaveAttribute("aria-disabled", "true")
  expect(store.saved).toHaveLength(1)
})

describe("after saving", () => {
  const LOCKED = {
    ...THREE_POT,
    foods: THREE_POT.foods.map((food) => ({ ...food, locked: food.id === CHICKEN.id })),
  }

  test("the same pot stays, now with its name, and the page says that it was saved", async () => {
    await openSaveDialog({ potDraftStore: createStore(LOCKED) })
    await name.fill("Frango")
    await save.click()
    await expect.element(done).toMatchTextContent("Marmita salva.")
    await expect.element(dialog).not.toBeInTheDocument()
    await expect.element(title).toHaveTextContent("Frango")
    await expect.element(updateButton).toHaveFocus()
    await expect.element(kcal).toHaveValue("560")
    for (const [food, grams] of [
      [BEANS, "136"],
      [RICE, "243"],
      [CHICKEN, "92"],
    ] as const) {
      await expect.element(getGrams(food)).toHaveValue(grams)
    }
    await expect.element(getLock(CHICKEN)).toHaveAttribute("aria-pressed", "true")
    await expect.element(getLock(RICE)).toHaveAttribute("aria-pressed", "false")
    await expect.element(undo).toHaveAttribute("aria-disabled", "true")
    await expectEnoughContrast()
  })

  test("the toast waits for the dialog to be gone, and never shows inside it", async () => {
    await openSaveDialog()
    const seen: string[] = []
    const observer = new MutationObserver(() => {
      const isOpen = document.querySelector("dialog") !== null
      if (document.body.textContent.includes("Marmita salva."))
        seen.push(isOpen ? "early" : "after")
    })
    onTestFinished(() => observer.disconnect())
    observer.observe(document.body, { childList: true, subtree: true })
    await name.fill("Frango")
    await save.click()
    await expect.element(done).toBeVisible()
    expect(seen).not.toHaveLength(0)
    expect(seen).not.toContain("early")
  })

  test("the dialog keeps its title and its pot while it closes", async () => {
    await openSaveDialog()
    await name.fill("Frango")
    const closing = holdClosing()
    press(save)
    const { dialog: held, finish } = await closing
    await expect.element(title).toHaveTextContent("Frango")
    expect(held.querySelector("h2")?.textContent).toBe("Salvar marmita")
    expect(held.textContent).toContain("kcal · 471 g")
    finish()
    await expect.element(done).toBeVisible()
  })

  test("a change goes to the draft, and only updating goes to the lunchbox", async () => {
    const lunchboxStore = createLunchboxes()
    const potDraftStore = createStore(THREE_POT)
    await openSaveDialog({ lunchboxStore, potDraftStore })
    await name.fill("Frango")
    await save.click()
    await expect.element(done).toBeVisible()
    await type(getGrams(RICE), "150")
    const [lunchbox] = lunchboxStore.saved
    expect(lunchbox?.pot).toEqual(THREE_POT)
    expect(await potDraftStore.read()).toMatchObject({ lunchboxId: lunchbox?.id })

    await updateButton.click()
    const updating = page.getByRole("dialog", { name: "Atualizar marmita" })
    await updating.getByRole("button", { name: "Atualizar marmita", exact: true }).click()
    await expect.element(done).toMatchTextContent("Marmita atualizada.")
    await expect.element(updating).not.toBeInTheDocument()
    expect(lunchboxStore.saved).toHaveLength(1)
    expect(lunchboxStore.saved[0]?.pot.foods.map(({ grams }) => Math.round(grams))).toContain(150)
    // It goes back only to the pot that was saved.
    await expect.element(undo).toHaveAttribute("aria-disabled", "true")
  })

  test("closing it while it saves still says that it was saved, once", async () => {
    const store = createLunchboxes()
    const disk = createSlow<undefined>()
    await openSaveDialog({
      lunchboxStore: {
        ...store,
        save: async (lunchbox) => {
          await disk.promise
          return store.save(lunchbox)
        },
      },
    })
    await name.fill("Frango")
    await save.click()
    await closeButton.click()
    await expect.element(dialog).not.toBeInTheDocument()
    await expect.element(done).not.toBeInTheDocument()
    disk.finish(undefined)
    await expect.element(done).toMatchTextContent("Marmita salva.")
    await expect.element(title).toHaveTextContent("Frango")
  })

  test("a deletion can still be undone after its toast gave way to this one", async () => {
    const other = createLunchbox({ id: "other", name: "Peixe" })
    const lunchboxStore = createLunchboxes(other)
    await openSaveDialog({ lunchboxStore })
    await closeButton.click()
    await expect.element(dialog).not.toBeInTheDocument()
    await cards.getByRole("button", { name: "Mais opções" }).click()
    await cards.getByRole("button", { name: "Excluir", exact: true }).click()
    const deleted = page.getByRole("status").filter({ hasText: "excluída" })
    await expect.element(deleted).toBeVisible()

    await openButton.click()
    await name.fill("Frango")
    await save.click()
    await expect.element(done).toMatchTextContent("Marmita salva.")
    await expect.element(deleted).not.toBeInTheDocument()
    await done.getByRole("button", { name: "Fechar" }).click()
    await deleted.getByRole("button", { name: "Desfazer" }).click()
    await expect
      .poll(() => lunchboxStore.saved.map((lunchbox) => lunchbox.name).toSorted())
      .toEqual(["Frango", "Peixe"])
  })
})

for (const way of ["Esc", "the X"]) {
  test(`${way} closes it, and the pot and its history are the same`, async () => {
    await openSaveDialog()
    await closeButton.click()
    await getLock(RICE).click()
    await openButton.click()
    await name.fill("Frango")
    if (way === "Esc") await userEvent.keyboard("{Escape}")
    else await closeButton.click()
    await expect.element(dialog).not.toBeInTheDocument()
    await expect.element(openButton).toHaveFocus()
    await expect.element(kcal).toHaveValue("560")
    await expect.element(getGrams(BEANS)).toHaveValue("136")
    await expect.element(undo).toHaveAttribute("aria-disabled", "false")

    // Clean the next time.
    await openButton.click()
    await expect.element(name).toHaveValue("")
  })
}

test("another tab can empty the pot meanwhile: the name stays, and there is nothing to save", async () => {
  const potDraftStore = createStore(THREE_POT)
  await openSaveDialog({ potDraftStore })
  await name.fill("Frango")
  await potDraftStore.save({ ...THREE_POT, foods: [] })
  returnToTab()
  await expect.element(save).toBeDisabled()
  await expect.element(name).toHaveValue("Frango")
})

test("another tab can change the pot meanwhile, and the focus still goes back to the button", async () => {
  const potDraftStore = createStore(THREE_POT)
  await openSaveDialog({ potDraftStore })
  await potDraftStore.save({ ...THREE_POT, foods: THREE_POT.foods.slice(1) })
  returnToTab()
  await expect.element(dialog.getByRole("listitem")).toHaveLength(2)
  await userEvent.keyboard("{Escape}")
  await expect.element(dialog).not.toBeInTheDocument()
  await expect.element(openButton).toHaveFocus()
})

for (const [width, height] of [
  [1440, 900],
  [390, 844],
  [360, 780],
  [320, 568],
  // A phone with the keyboard open.
  [360, 420],
] as const) {
  test(`everything fits and can be reached at ${width}x${height}`, async () => {
    await resize(width, height)
    const pot = createSaved(FOODS.map((food) => [food, 50]))
    await openSaveDialog({ potDraftStore: createStore(pot) })
    await expect.element(name).toHaveFocus()
    // While it still grows, everything is a little smaller.
    await Promise.allSettled(document.getAnimations().map((animation) => animation.finished))
    for (const part of [name, save, closeButton]) {
      await expect.element(part).toBeInViewport({ ratio: 1 })
    }
    const panel = dialog.element().querySelector("form")
    if (!panel) throw new Error("the dialog has no panel")
    const { left, right } = panel.getBoundingClientRect()
    for (const text of panel.querySelectorAll("span, h2, h3, p, label")) {
      if (text.closest(".sr-only")) continue
      const box = text.getBoundingClientRect()
      expect(box.left).toBeGreaterThanOrEqual(left + 16)
      expect(box.right).toBeLessThanOrEqual(right - 16)
    }
    const [protein, carbs] = ["proteína", "carbo"].map(
      (macro) => dialog.getByText(macro, { exact: true }).element().parentElement
    )
    expect(protein?.getBoundingClientRect().top).toBe(carbs?.getBoundingClientRect().top)
    expectEasyToTouch([name, save, closeButton, dialog.getByText("Janta", { exact: true })])
    // Axe cannot judge a text that the scroll cuts.
    if (height > 800) await expectEnoughContrast()
  })
}
