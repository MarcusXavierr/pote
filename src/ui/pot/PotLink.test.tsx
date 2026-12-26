import { describe, expect, onTestFinished, test, vi } from "vitest"
import { page } from "vitest/browser"
import type { Food } from "../../core/domain/food"
import type { SavedDraft } from "../../core/domain/potEditor"
import { createLunchbox, createLunchboxes } from "../lunchboxes/testLunchboxes"
import { LunchboxesPage } from "../lunchboxes/LunchboxesPage"
import { LanguageSwitch } from "../LanguageSwitch"
import { renderWithPorts } from "../renderWithPorts"
import { afterPaint, createSlow, press, returnToTab } from "../testing"
import { PotBuilder } from "./PotBuilder"
import {
  add,
  createSaved,
  createStore,
  getGrams,
  getLock,
  getMore,
  getRemove,
  kcal,
  list,
  openBuilder,
  toast,
  type,
  undo,
} from "./testBuilder"
import { BEANS, BROCCOLI, CARROT, CHICKEN, FOODS, RICE } from "./testFoods"

const LINK = "560.t410-148.t3-100.t561-199.t100-80.t109-80"
const REFUSED = "Não deu pra abrir a marmita desse link."

/** The person's own pot, with the chicken locked. */
const OWN: SavedDraft = {
  ...createSaved([
    [RICE, 353],
    [CHICKEN, 125],
  ]),
  lunchboxId: "gone",
}
const LOCKED: SavedDraft = {
  ...OWN,
  foods: OWN.foods.map((food) => ({ ...food, locked: food.id === CHICKEN.id })),
}
const OWN_LINK = "650.t3-353.t410-125"

async function expectGrams(...expected: (readonly [Food, number])[]) {
  for (const [food, grams] of expected) {
    await expect.element(getGrams(food)).toHaveValue(String(grams))
  }
  await expect.element(list.getByRole("listitem")).toHaveLength(expected.length)
}

const expectLink = () =>
  expectGrams([CHICKEN, 148], [RICE, 100], [BEANS, 199], [BROCCOLI, 80], [CARROT, 80])
const expectOwn = () => expectGrams([RICE, 353], [CHICKEN, 125])

type History = Awaited<ReturnType<typeof openBuilder>>
const expectAddress = (history: History, address: string) =>
  expect.poll(() => history.location.href).toBe(address)

const openLink = (m: string, ports: Parameters<typeof openBuilder>[0] = {}) =>
  openBuilder(ports, FOODS, `/?m=${m}`)

/** What the menu does. */
const openWithoutLink = (history: History) => history.push("/")

describe("the pot of a link", () => {
  test("opens over the person's own, which stays saved and comes back without the link", async () => {
    const store = createStore(LOCKED)
    const history = await openLink(LINK, { potDraftStore: store })
    await expectLink()
    await expect.element(kcal).toHaveValue("560")
    await expect.element(undo).toHaveAttribute("aria-disabled", "true")
    await expect
      .element(page.getByRole("heading", { level: 1 }))
      .toHaveTextContent("Seu pote de hoje")
    await expect.element(getLock(CHICKEN)).toHaveAttribute("aria-pressed", "false")
    expect(await store.read()).toBe(LOCKED)
    expect(history.location.href).toBe(`/?m=${LINK}`)

    openWithoutLink(history)
    await expectOwn()
    await expect.element(getLock(CHICKEN)).toHaveAttribute("aria-pressed", "true")
    await expectAddress(history, `/?m=${OWN_LINK}`)
    history.back()
    await expectLink()
    expect(await store.read()).toBe(LOCKED)
  })

  test("the person's own comes back with its history", async () => {
    const history = await openBuilder({ potDraftStore: createStore(OWN) })
    await getLock(CHICKEN).click()
    await expectAddress(history, `/?m=${OWN_LINK}`)
    history.push(`/?m=${LINK}`)
    await expectLink()
    openWithoutLink(history)
    await expectOwn()
    await undo.click()
    await expect.element(getLock(CHICKEN)).toHaveAttribute("aria-pressed", "false")
  })

  test("the first change makes it the person's own, and undoing goes back to the link", async () => {
    const store = createStore(LOCKED)
    const history = await openLink(LINK, { potDraftStore: store })
    await type(getGrams(RICE), "150")
    await expectAddress(history, "/?m=560.t410-124.t3-150.t561-167.t100-80.t109-80")
    expect((await store.read())?.foods).toHaveLength(5)
    expect(await store.read()).not.toHaveProperty("lunchboxId")
    openWithoutLink(history)
    await expect.element(getGrams(RICE)).toHaveValue("150")
    await undo.click()
    await expectLink()
    await expect.element(undo).toHaveAttribute("aria-disabled", "true")
    await expectAddress(history, `/?m=${LINK}`)
  })

  test("locking a food is a change too, and the address stays the same", async () => {
    const store = createStore(LOCKED)
    const history = await openLink(LINK, { potDraftStore: store })
    await getLock(RICE).click()
    await expect.poll(async () => (await store.read())?.foods.length).toBe(5)
    await expect.element(getLock(RICE)).toHaveAttribute("aria-pressed", "true")
    openWithoutLink(history)
    await expectAddress(history, `/?m=${LINK}`)
    await expect.element(getLock(RICE)).toHaveAttribute("aria-pressed", "true")
  })

  test("a change that is refused is not one", async () => {
    const store = createStore(OWN)
    const history = await openLink("409.t410-257", { potDraftStore: store })
    await type(getGrams(CHICKEN), "0")
    await expect.element(toast).toMatchTextContent("pelo menos um alimento com gramas")
    await expect.element(getGrams(CHICKEN)).toHaveValue("257")
    expect(await store.read()).toBe(OWN)
    openWithoutLink(history)
    await expectOwn()
  })

  test("another tab changes the person's own under it", async () => {
    const store = createStore(OWN)
    const history = await openLink(LINK, { potDraftStore: store })
    await expectLink()
    await store.save(createSaved([[BEANS, 855]]))
    returnToTab()
    // The one of the link has the focus of the person until it is left.
    await getGrams(RICE).click()
    await expect.element(getGrams(RICE)).toHaveFocus()
    await expectLink()
    openWithoutLink(history)
    await expectGrams([BEANS, 855])
  })

  test("equal to the person's own, it is the person's own", async () => {
    await openLink(OWN_LINK, { potDraftStore: createStore(LOCKED) })
    await expectOwn()
    await expect.element(getLock(CHICKEN)).toHaveAttribute("aria-pressed", "true")
  })

  test("opens even when the saved pot cannot be read", async () => {
    await openLink(LINK, {
      potDraftStore: { ...createStore(), read: () => Promise.reject(new Error("damaged")) },
    })
    await expectLink()
    await expect.element(page.getByText("Não deu pra ler seu pote salvo.")).not.toBeInTheDocument()
  })

  test("never shows the person's own while the foods load", async () => {
    const foods = createSlow<Food[]>()
    await openLink(LINK, {
      potDraftStore: createStore(),
      foodCatalog: { sources: [], load: () => foods.promise },
    })
    await expect.element(list).toBeVisible()
    await expect.element(kcal).not.toBeInTheDocument()
    await expect.element(toast).not.toBeInTheDocument()
    foods.finish(FOODS)
    await expectLink()
  })

  test("waits when the foods fail, and opens after trying again", async () => {
    const network = { isDown: true }
    const history = await openLink(LINK, {
      foodCatalog: {
        sources: [],
        load: async () => {
          if (network.isDown) throw new Error("offline")
          return FOODS
        },
      },
    })
    const tryAgain = page.getByRole("button", { name: "Tentar de novo" })
    await expect.element(tryAgain).toBeVisible()
    await expect.element(kcal).not.toBeInTheDocument()
    await expect.element(page.getByText(REFUSED)).not.toBeInTheDocument()
    expect(history.location.href).toBe(`/?m=${LINK}`)
    network.isDown = false
    await tryAgain.click()
    await expectLink()
  })
})

test("saving the pot of a link makes a new lunchbox of the person's own", async () => {
  const other = createLunchbox({ id: "gone", name: "Do rascunho" })
  const lunchboxStore = createLunchboxes(other)
  const potDraftStore = createStore(LOCKED)
  const history = await openLink(LINK, { potDraftStore, lunchboxStore })
  const card = page.getByRole("region", { name: "Calorias do pote" })
  await card.getByRole("button", { name: "Salvar marmita", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Salvar marmita" })
  await dialog.getByRole("textbox", { name: "Nome da marmita" }).fill("Da Ana")
  await dialog.getByRole("button", { name: "Salvar marmita", exact: true }).click()
  await expect.element(page.getByRole("heading", { level: 1 })).toHaveTextContent("Da Ana")
  await expectLink()
  expect(lunchboxStore.saved.map(({ name }) => name)).toEqual(["Da Ana", "Do rascunho"])
  expect(await potDraftStore.read()).toMatchObject({ lunchboxId: lunchboxStore.saved[0]?.id })
  await expect.poll(() => history.location.state.ownPot).toBe(true)
  expect(history.location.href).toBe(`/?m=${LINK}`)
})

test("a new pot after a link leaves the link where it was", async () => {
  const { history } = await renderWithPorts(
    <>
      <PotBuilder />
      <LunchboxesPage />
    </>,
    {
      foodCatalog: { sources: [], load: async () => FOODS },
      lunchboxStore: createLunchboxes(createLunchbox()),
    },
    `/?m=${LINK}`
  )
  await expectLink()
  await page.getByRole("button", { name: "Nova marmita" }).click()
  await expectAddress(history, "/")
  await expect.element(getGrams(RICE)).not.toBeInTheDocument()
  await expect.element(kcal).toHaveValue("650")
  history.back()
  await expectLink()
})

describe("a link that is refused", () => {
  for (const [reason, search] of [
    ["an unknown food", "m=560.t410-148.t99999-10"],
    ["two pots", `m=${LINK}&m=${LINK}`],
    ["nothing", "m="],
    ["markup", "m=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E"],
  ] as const) {
    test(`with ${reason}, shows the person's own pot, says so once and corrects the address`, async () => {
      const store = createStore(LOCKED)
      const history = await openBuilder({ potDraftStore: store }, FOODS, `/?${search}&from=friend`)
      await expect.element(toast).toMatchTextContent(REFUSED)
      await expectOwn()
      await expect.element(getLock(CHICKEN)).toHaveAttribute("aria-pressed", "true")
      await expectAddress(history, `/?m=${OWN_LINK}&from=friend`)
      expect(await store.read()).toBe(LOCKED)
      await toast.getByRole("button", { name: "Fechar" }).click()
      await getLock(CHICKEN).click()
      await expect.element(toast).not.toBeInTheDocument()
    })
  }

  test("leaves the address clean when the person has no pot", async () => {
    const history = await openLink("560")
    await expect.element(toast).toMatchTextContent(REFUSED)
    await expectAddress(history, "/")
    await expect.element(kcal).toHaveValue("650")
  })
})

describe("right after a change, before the address has it", () => {
  const more = getMore(RICE)
  const english = page.getByRole("link", { name: "English" })
  const getEnglish = () => english.element().getAttribute("href")

  async function openWithSwitch(address: string) {
    const { history } = await renderWithPorts(
      <>
        <LanguageSwitch />
        <PotBuilder />
      </>,
      {
        foodCatalog: { sources: [], load: async () => FOODS },
        potDraftStore: createStore(LOCKED),
      },
      address
    )
    await expect.element(more).toBeVisible()
    return history
  }

  test("the other language gets the pot of the screen", async () => {
    const history = await openWithSwitch("/?tag=a%20b")
    await expectAddress(history, `/?tag=a+b&m=${OWN_LINK}`)
    await getLock(CHICKEN).click()
    press(more)
    // React renders before anything else happens.
    await Promise.resolve()
    // The address is still the old one, and only the link is right.
    expect(history.location.href).toBe(`/?tag=a+b&m=${OWN_LINK}`)
    const newest = getEnglish()
    expect(newest).toContain(".t3-358.")
    await expectAddress(history, newest?.replace("/en", "/") ?? "")
  })

  test("the pot of a link goes to the other language as it is", async () => {
    await openWithSwitch(`/?m=${LINK}&tag=a%20b`)
    await expectLink()
    expect(getEnglish()).toBe(`/en?m=${LINK}&tag=a%20b`)
  })

  test("the first change of a link makes the address their own at once, for a reload", async () => {
    const history = await openWithSwitch(`/?m=${LINK}`)
    await expectLink()
    onTestFinished(() => void vi.useRealTimers())
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    press(more)
    // Much less than the pause of the other changes, with time for React.
    for (let frame = 0; frame < 20; frame++) {
      await vi.advanceTimersByTimeAsync(1)
      await afterPaint()
    }
    expect(history.location.state.ownPot).toBe(true)
    expect(history.location.href).toContain(".t3-105.")
  })
})

describe("the address of the person's own pot", () => {
  test("follows each change, without new entries, and an empty pot has none", async () => {
    const history = await openBuilder()
    await add(CHICKEN)
    await expectAddress(history, "/?m=650.t410-409")
    await add(RICE)
    await expectAddress(history, `/?m=${OWN_LINK}`)
    await getRemove(RICE).click()
    await getRemove(CHICKEN).click()
    await expectAddress(history, "/")
    expect(history.length).toBe(1)
  })

  test("keeps the other parameters letter by letter", async () => {
    const history = await openBuilder({}, FOODS, "/?x=12345e67&tag=a&tag=b#top")
    await add(CHICKEN)
    await expectAddress(history, "/?x=12345e67&tag=a&tag=b&m=650.t410-409#top")
  })

  test("follows the pot that another tab saved", async () => {
    const store = createStore(OWN)
    const history = await openBuilder({ potDraftStore: store })
    await expectAddress(history, `/?m=${OWN_LINK}`)
    await store.save(createSaved([[BEANS, 855]]))
    returnToTab()
    await expectAddress(history, "/?m=650.t561-855")
    await expectGrams([BEANS, 855])
  })

  test("an older one, in the history, opens the newest", async () => {
    const history = await openBuilder({ potDraftStore: createStore(OWN) })
    await expectAddress(history, `/?m=${OWN_LINK}`)
    openWithoutLink(history)
    await expectAddress(history, `/?m=${OWN_LINK}`)
    await getRemove(RICE).click()
    await expectAddress(history, "/?m=650.t410-409")
    history.back()
    await expectAddress(history, "/?m=650.t410-409")
    await expectGrams([CHICKEN, 409])
  })

  test("goes on when the browser refuses to save, and the pot stays the person's own", async () => {
    const history = await openBuilder({
      potDraftStore: { read: async () => null, save: () => Promise.reject(new Error("full")) },
    })
    await add(CHICKEN)
    await expectAddress(history, "/?m=650.t410-409")
    await add(RICE)
    await expectAddress(history, `/?m=${OWN_LINK}`)
    await undo.click()
    await expectAddress(history, "/?m=650.t410-409")
    // Without this mark, a reload opens the pot from the address, which is the only place that has it.
    expect(history.location.state.ownPot).toBe(false)
    await expect.element(undo).toHaveAttribute("aria-disabled", "false")
  })
})
