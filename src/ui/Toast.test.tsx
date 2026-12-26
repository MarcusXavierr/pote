import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from "vitest"
import { useRef, useState } from "react"
import { type Locator, page, userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"
import { Button } from "./Button"
import { expectEasyToTouch, expectEnoughContrast } from "./testing"
import { ToastProvider, useToast } from "./Toast"

const DELETED = "Marmita excluída."
const NOT_SAVED = "Não deu pra salvar. Tente de novo."

const deleteButton = page.getByRole("button", { name: "Excluir" })
const failButton = page.getByRole("button", { name: "Mostrar erro" })
const neutralToast = page.getByRole("status")
const errorToast = page.getByRole("alert")
const getCloseButton = (toast: Locator) => toast.getByRole("button", { name: "Fechar" })

function ToastButtons() {
  const showToast = useToast()
  return (
    <>
      <Button variant="secondary" onClick={() => showToast({ tone: "neutral", message: DELETED })}>
        Excluir
      </Button>
      <Button variant="secondary" onClick={() => showToast({ tone: "error", message: NOT_SAVED })}>
        Mostrar erro
      </Button>
    </>
  )
}

function ToastWithAction({ onUndo = () => {} }: { onUndo?: () => void }) {
  const showToast = useToast()
  const isOpen = useRef<() => boolean>(() => false)
  const [wasOpen, setWasOpen] = useState<boolean>()
  return (
    <>
      <h1 tabIndex={-1}>Minhas marmitas</h1>
      <Button
        variant="secondary"
        onClick={() => {
          isOpen.current = showToast({
            tone: "neutral",
            message: "3 marmitas excluídas.",
            action: { label: "Desfazer", onClick: onUndo },
          })
        }}
      >
        Excluir três
      </Button>
      <Button variant="secondary" onClick={() => setWasOpen(isOpen.current())}>
        Conferir
      </Button>
      <p>{wasOpen === undefined ? "" : `aberto: ${wasOpen ? "sim" : "não"}`}</p>
      <ToastButtons />
    </>
  )
}

const SCREEN = (
  <ToastProvider>
    <ToastButtons />
  </ToastProvider>
)

/** Moves the clock, then waits for React, which updates the screen after the timer runs. */
async function passTime(ms: number) {
  await vi.advanceTimersByTimeAsync(ms)
  await new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve))
  })
}

/** Presses a button without moving a fake clock, which a click does while it waits. */
async function pressFromKeyboard(button: Locator) {
  button.element().focus()
  await userEvent.keyboard("{Enter}")
}

/** `expect.element` also moves a fake clock, so a toast that is late could still pass. */
async function expectClosedByNow(toast: Locator) {
  vi.useRealTimers()
  await expect.element(toast).not.toBeInTheDocument()
}

describe("as time passes", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  for (const { tone, button, toast, message } of [
    { tone: "neutral", button: deleteButton, toast: neutralToast, message: DELETED },
    { tone: "error", button: failButton, toast: errorToast, message: NOT_SAVED },
  ]) {
    test(`the ${tone} toast closes by itself`, async () => {
      await render(SCREEN)
      // Away from the toast, which waits while the pointer is on it.
      await button.hover()
      await pressFromKeyboard(button)

      await passTime(7000)
      await expect.element(toast).toBeVisible()
      await expect.element(toast).toMatchTextContent(message)
      await passTime(1000)
      await expectClosedByNow(toast)
    })

    test(`the ${tone} toast waits while the pointer or the focus is on it`, async () => {
      await render(SCREEN)
      await button.click()

      await toast.hover()
      await passTime(10_000)
      await expect.element(toast).toBeVisible()

      getCloseButton(toast).element().focus()
      await button.hover()
      await passTime(10_000)
      await expect.element(toast).toBeVisible()

      button.element().focus()
      await passTime(8000)
      await expectClosedByNow(toast)
    })
  }

  test("the same toast shown again starts its time over", async () => {
    await render(SCREEN)
    await deleteButton.hover()
    for (let times = 0; times < 2; times += 1) {
      await pressFromKeyboard(deleteButton)
      await passTime(7000)
      await expect.element(neutralToast).toBeVisible()
    }
  })
})

test("a new toast replaces the current one", async () => {
  await render(SCREEN)
  await failButton.click()
  await expect.element(errorToast).toBeVisible()
  await deleteButton.click()
  await expect.element(neutralToast).toBeVisible()
  await expect.element(errorToast).not.toBeInTheDocument()
})

test("its close button closes it and is big enough to touch", async () => {
  await render(SCREEN)
  await failButton.click()
  await expect.element(errorToast).toBeVisible()
  expectEasyToTouch([getCloseButton(errorToast)])
  await getCloseButton(errorToast).click()
  await expect.element(errorToast).not.toBeInTheDocument()
})

const renderScreen = (onUndo?: () => void) =>
  render(
    <ToastProvider>
      <ToastWithAction onUndo={onUndo} />
    </ToastProvider>
  )

describe("a toast with an action", () => {
  const deleteThree = page.getByRole("button", { name: "Excluir três" })
  const check = page.getByRole("button", { name: "Conferir" })
  const undo = page.getByRole("button", { name: "Desfazer" })

  test("runs it once and closes, with the focus on the title of the page", async () => {
    let undone = 0
    await renderScreen(() => {
      undone += 1
    })
    await deleteThree.click()
    expectEasyToTouch([undo, getCloseButton(neutralToast)])
    await expectEnoughContrast()
    await undo.click()
    await expect.element(neutralToast).not.toBeInTheDocument()
    expect(undone).toBe(1)
    await expect.element(page.getByRole("heading", { level: 1 })).toHaveFocus()
  })

  test("says whether it is still open", async () => {
    await renderScreen()
    await deleteThree.click()
    await check.click()
    await expect.element(page.getByText("aberto: sim")).toBeVisible()
    await getCloseButton(neutralToast).click()
    await check.click()
    await expect.element(page.getByText("aberto: não")).toBeVisible()
  })

  test("comes back after an error that has none, because it is the only way to undo", async () => {
    await renderScreen()
    await deleteThree.click()
    await failButton.click()
    await expect.element(errorToast).toBeVisible()
    await expect.element(undo).not.toBeInTheDocument()
    await check.click()
    await expect.element(page.getByText("aberto: sim")).toBeVisible()
    await getCloseButton(errorToast).click()
    await expect.element(undo).toBeVisible()
    // Not a click, which could still be the second tap of a double tap.
    await pressFromKeyboard(getCloseButton(neutralToast))
    await expect.element(neutralToast).not.toBeInTheDocument()
  })

  test("a double tap on the X of the newer one does not close it too, and a later tap does", async () => {
    await renderScreen()
    await deleteThree.click()
    await failButton.click()
    await getCloseButton(errorToast).dblClick()
    await expect.element(errorToast).not.toBeInTheDocument()
    await expect.element(undo).toBeVisible()
    await expect
      .poll(async () => {
        const close = getCloseButton(neutralToast).query()
        close?.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }))
        await new Promise(requestAnimationFrame)
        return neutralToast.query()
      })
      .toBeNull()
  })

  for (const width of [360, 320]) {
    test(`keeps the button and the X beside the text at ${width}px`, async () => {
      const { innerWidth, innerHeight } = window
      onTestFinished(() => page.viewport(innerWidth, innerHeight))
      await page.viewport(width, 800)
      await renderScreen()
      await deleteThree.click()
      const text = page.getByText("3 marmitas excluídas.").element().getBoundingClientRect()
      const [undoBox, closeBox] = [undo, getCloseButton(neutralToast)].map((button) =>
        button.element().getBoundingClientRect()
      )
      expect(undoBox?.left).toBeGreaterThanOrEqual(text.right)
      expect(closeBox?.left).toBeGreaterThanOrEqual(undoBox?.right ?? Number.NaN)
      expect(undoBox?.top).toBe(closeBox?.top)
      expect(text.height).toBeLessThanOrEqual(width === 360 ? 24 : 48)
    })
  }
})

for (const { tone, button, toast } of [
  { tone: "neutral", button: deleteButton, toast: neutralToast },
  { tone: "error", button: failButton, toast: errorToast },
]) {
  test(`the texts of the ${tone} toast have enough contrast`, async () => {
    await render(SCREEN)
    await button.click()
    await expect.element(toast).toBeVisible()
    await expectEnoughContrast()
  })
}
