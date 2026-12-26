import { describe, expect, onTestFinished, test } from "vitest"
import { page } from "vitest/browser"
import type { SavedDraft } from "../../core/domain/potEditor"
import type { LunchboxStore } from "../../core/ports/LunchboxStore"
import {
  createSaved,
  createStore,
  getGrams,
  getLock,
  kcal,
  openBuilder,
  type,
  undo,
} from "../pot/testBuilder"
import { CHICKEN, OIL, RICE } from "../pot/testFoods"
import type { Ports } from "../ports"
import { createSlow, expectEnoughContrast, holdClosing, press, returnToTab } from "../testing"
import { createLunchbox, createLunchboxes, THREE_POT } from "./testLunchboxes"

const title = page.getByRole("heading", { level: 1 }).first()
const card = page.getByRole("region", { name: "Calorias do pote" })
const updateButton = card.getByRole("button", { name: "Atualizar marmita", exact: true })
const saveButton = card.getByRole("button", { name: "Salvar marmita", exact: true })
const dialog = page.getByRole("dialog", { name: "Atualizar marmita" })
const name = dialog.getByRole("textbox", { name: "Nome da marmita" })
const update = dialog.getByRole("button", { name: "Atualizar marmita", exact: true })
const getMeal = (meal: string) => dialog.getByRole("radio", { name: meal, exact: true })

const FIRST = createLunchbox({ id: "first", meal: "dinner" })
const OTHER = createLunchbox({ id: "other", name: "Peixe com legumes" })
const LINKED: SavedDraft = { ...THREE_POT, lunchboxId: "first" }

async function openLinked(lunchboxStore: LunchboxStore, ports: Partial<Ports> = {}) {
  await openBuilder({ potDraftStore: createStore(LINKED), lunchboxStore, ...ports })
}

async function resize(width: number) {
  const { innerWidth, innerHeight } = window
  onTestFinished(() => page.viewport(innerWidth, innerHeight))
  await page.viewport(width, 800)
}

describe("a pot that came from a lunchbox", () => {
  test("has its name in the title, and the dialog comes filled in", async () => {
    await openLinked(createLunchboxes(OTHER, FIRST))
    await expect.element(title).toHaveTextContent("Frango com arroz")
    await updateButton.click()
    await expect.element(dialog).toBeVisible()
    await expect.element(name).toHaveValue("Frango com arroz")
    await expect.element(getMeal("Janta")).toBeChecked()
    // The keyboard of a phone would cover a form that is ready.
    await expect.element(dialog.getByRole("button", { name: "Fechar" }).first()).toHaveFocus()
    await expect.element(update).toBeEnabled()
    await expectEnoughContrast()
  })

  test("saving changes that same lunchbox, with its new name, meal and pot, and counts as a use", async () => {
    const store = createLunchboxes(OTHER, FIRST)
    await openLinked(store)
    await type(getGrams(RICE), "100")
    await updateButton.click()
    await name.fill("Frango com menos arroz")
    await dialog.getByText("Almoço", { exact: true }).click()
    await update.click()
    await expect.element(title).toHaveTextContent("Frango com menos arroz")
    await expect.element(dialog).not.toBeInTheDocument()
    await expect.element(getGrams(RICE)).toHaveValue("100")
    expect(store.saved).toHaveLength(2)
    expect(store.saved[0]).toBe(OTHER)
    const saved = store.saved[1]
    expect(saved).toMatchObject({
      id: "first",
      name: "Frango com menos arroz",
      meal: "lunch",
      savedAt: FIRST.savedAt,
    })
    expect(Date.now() - Date.parse(saved?.lastUsedAt ?? "")).toBeLessThan(60_000)
    expect(saved?.pot.foods.map(({ grams }) => Math.round(grams))).toContain(100)
    expect(saved?.pot).not.toHaveProperty("lunchboxId")
  })

  test("saves another one when it was deleted while the dialog was open", async () => {
    const store = createLunchboxes(FIRST)
    const potDraftStore = createStore(LINKED)
    await openLinked(store, { potDraftStore })
    await updateButton.click()
    await expect.element(name).toHaveValue("Frango com arroz")
    await store.remove(FIRST)
    const closing = holdClosing()
    press(update)
    const { dialog: held, finish } = await closing
    // The pot already comes from the new one.
    await expect.poll(async () => (await potDraftStore.read())?.lunchboxId).toBe(store.saved[0]?.id)
    // What the person pressed stays until it is gone.
    expect(held.querySelector("h2")?.textContent).toBe("Atualizar marmita")
    expect(held.querySelector("[type=submit]")?.textContent).toBe("Atualizar marmita")
    finish()
    await expect.element(page.getByText("Marmita salva.")).toBeVisible()
    await expect.element(title).toHaveTextContent("Frango com arroz")
    await expect.element(dialog).not.toBeInTheDocument()
    expect(store.saved).toHaveLength(1)
    expect(store.saved[0]).toMatchObject({ name: "Frango com arroz", lastUsedAt: null })
    expect(store.saved[0]?.id).not.toBe("first")
    expect(store.saved[0]?.savedAt).not.toBe(FIRST.savedAt)
  })

  test("never takes the pot of another lunchbox, which another tab opened meanwhile", async () => {
    const store = createLunchboxes(OTHER, FIRST)
    const potDraftStore = createStore(LINKED)
    await openLinked(store, { potDraftStore })
    await updateButton.click()
    await expect.element(name).toHaveValue("Frango com arroz")
    await potDraftStore.save({ ...createSaved([[OIL, 50]]), lunchboxId: "other" })
    returnToTab()
    const saving = page.getByRole("dialog", { name: "Salvar marmita" })
    await saving.getByRole("button", { name: "Salvar marmita", exact: true }).click()
    await expect.poll(() => store.saved.length).toBe(3)
    expect(store.saved.slice(1)).toEqual([OTHER, FIRST])
    expect(store.saved[0]?.pot.foods.map(({ id }) => id)).toEqual([OIL.id])
  })

  test("is a pot like any other when the lunchbox no longer exists", async () => {
    await openLinked(createLunchboxes(OTHER))
    await expect.element(saveButton).toBeVisible()
    await expect.element(title).toHaveTextContent("Seu pote de hoje")
  })

  test("is a pot like any other when the list cannot be read", async () => {
    await openLinked({
      ...createLunchboxes(),
      read: () => Promise.reject(new Error("broken")),
    })
    await expect.element(saveButton).toBeVisible()
    await expect.element(title).toHaveTextContent("Seu pote de hoje")
  })

  test("waits for the list, so that the button does not change under the finger", async () => {
    const reading = createSlow<Awaited<ReturnType<LunchboxStore["read"]>>>()
    await openLinked({ ...createLunchboxes(), read: () => reading.promise })
    await expect.element(saveButton).toBeDisabled()
    await expect.element(kcal).not.toBeInTheDocument()
    reading.finish({ lunchboxes: [FIRST], damaged: 0 })
    await expect.element(updateButton).toBeEnabled()
  })

  test("coming back to the tab keeps the history", async () => {
    await openLinked(createLunchboxes(FIRST))
    await getLock(CHICKEN).click()
    await expect.element(undo).toHaveAttribute("aria-disabled", "false")
    returnToTab()
    await getLock(RICE).click()
    await undo.click()
    await undo.click()
    await expect.element(getLock(CHICKEN)).toHaveAttribute("aria-pressed", "false")
    await expect.element(title).toHaveTextContent("Frango com arroz")
  })
})

test("a pot from no lunchbox keeps its history too, and never waits for the list", async () => {
  await openBuilder({
    potDraftStore: createStore(THREE_POT),
    lunchboxStore: { ...createLunchboxes(), read: () => createSlow<never>().promise },
  })
  await getLock(CHICKEN).click()
  returnToTab()
  await getLock(RICE).click()
  await undo.click()
  await undo.click()
  await expect.element(getLock(CHICKEN)).toHaveAttribute("aria-pressed", "false")
  await expect.element(undo).toHaveAttribute("aria-disabled", "true")
})

for (const width of [320, 360, 1280]) {
  test(`the longest name stays on one line at ${width}px, beside the weight`, async () => {
    await resize(width)
    await openLinked(createLunchboxes({ ...FIRST, name: "ç".repeat(60) }))
    await expect.element(title).toHaveTextContent("ç".repeat(60))
    const heading = title.element()
    const box = heading.getBoundingClientRect()
    const weight = page.getByText(/471 g/).element().getBoundingClientRect()
    expect(heading.scrollWidth).toBeGreaterThan(heading.clientWidth)
    // What it cuts sideways it must not cut from the letters.
    expect(heading.scrollHeight).toBeLessThanOrEqual(heading.clientHeight)
    expect(box.height).toBeLessThan(45)
    expect(box.right).toBeLessThan(weight.left)
    expect(weight.height).toBeLessThan(24)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width)
  })
}
