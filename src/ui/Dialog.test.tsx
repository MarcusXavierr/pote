import { StrictMode, useRef, useState } from "react"
import { describe, expect, onTestFinished, test, vi } from "vitest"
import { page, userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"
import { Button } from "./Button"
import { Dialog, type DialogHandle } from "./Dialog"
import {
  afterPaint,
  expectEasyToTouch,
  expectEnoughContrast,
  preferReducedMotion,
  press,
} from "./testing"
import { ToastProvider, useToast } from "./Toast"

const NOT_SAVED = "Não deu pra salvar. Tente de novo."

const openButton = page.getByRole("button", { name: "Renomear", exact: true })
const behind = page.getByRole("button", { name: "Atrás", exact: true })
const dialog = page.getByRole("dialog", { name: "Renomear marmita" })
// The first one: a toast inside the dialog has its own.
const closeButton = dialog.getByRole("button", { name: "Fechar", exact: true }).first()
const input = dialog.getByRole("textbox")
const save = dialog.getByRole("button", { name: "Salvar", exact: true })
const toast = page.getByRole("alert")
const closeToast = toast.getByRole("button", { name: "Fechar" })

type ScreenProps = { lines: number; onSubmit: () => void }

function Screen({ lines, onSubmit }: ScreenProps) {
  const [isOpen, setIsOpen] = useState(false)
  const showToast = useToast()
  const fail = () => showToast({ tone: "error", message: NOT_SAVED })
  return (
    <>
      <Button variant="secondary" onClick={() => setIsOpen(true)}>
        Renomear
      </Button>
      <Button variant="secondary" onClick={fail}>
        Atrás
      </Button>
      {isOpen && (
        <Dialog
          title="Renomear marmita"
          action={
            <Button type="submit" variant="primary">
              Salvar
            </Button>
          }
          onSubmit={() => {
            onSubmit()
            fail()
          }}
          onClosed={() => setIsOpen(false)}
        >
          <input aria-label="Nome" />
          {Array.from({ length: lines }, (_, line) => `Linha ${line + 1}`).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </Dialog>
      )}
    </>
  )
}

/** As in development, where React runs each effect twice. */
async function renderScreen({ lines = 2, onSubmit = () => {} }: Partial<ScreenProps> = {}) {
  await render(
    <StrictMode>
      <ToastProvider>
        <Screen lines={lines} onSubmit={onSubmit} />
      </ToastProvider>
    </StrictMode>
  )
}

async function open(props?: Partial<ScreenProps>) {
  await renderScreen(props)
  await openButton.click()
  await expect.element(dialog).toBeVisible()
}

const getDialog = () => {
  const element = document.querySelector("dialog")
  if (!element) throw new Error("there is no dialog")
  return element
}
const getPanel = () => {
  const panel = getDialog().querySelector("form")
  if (!panel) throw new Error("the dialog has no panel")
  return panel
}

async function resize(width: number, height: number) {
  const { innerWidth, innerHeight } = window
  onTestFinished(() => page.viewport(innerWidth, innerHeight))
  await page.viewport(width, height)
}

/** Finishes the opening, or the closing. */
function finishMoving() {
  for (const animation of getDialog().getAnimations({ subtree: true })) animation.finish()
}

describe("from the keyboard", () => {
  test("the focus stays inside, and goes back to the button after", async () => {
    await renderScreen()
    openButton.element().focus()
    await userEvent.keyboard("{Enter}")
    await expect.element(closeButton).toHaveFocus()
    for (const _ of [1, 2, 3, 4, 5, 6]) {
      await userEvent.tab()
      expect(document.activeElement).not.toBe(behind.element())
      expect(document.activeElement).not.toBe(openButton.element())
    }
    await userEvent.keyboard("{Escape}")
    await expect.element(openButton).toHaveFocus()
    await expect.element(dialog).not.toBeInTheDocument()
  })

  test("Enter in the field submits", async () => {
    const onSubmit = vi.fn()
    await open({ onSubmit })
    await input.click()
    await userEvent.keyboard("{Enter}")
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })
})

test("the X closes it, and it is easy to touch", async () => {
  await open()
  finishMoving()
  expectEasyToTouch([closeButton])
  await expectEnoughContrast()
  await closeButton.click()
  await expect.element(dialog).not.toBeInTheDocument()
  await expect.element(openButton).toHaveFocus()
})

test("a tap outside changes nothing", async () => {
  await open()
  await input.fill("Frango")
  await userEvent.click(getDialog(), { position: { x: 5, y: 5 } })
  await afterPaint()
  expect(getDialog().open).toBe(true)
  await expect.element(input).toHaveValue("Frango")
})

test("the page behind does not scroll, and comes back after", async () => {
  await open()
  const { documentElement } = document
  expect(getComputedStyle(documentElement).overflowY).toBe("hidden")
  await closeButton.click()
  await expect.element(dialog).not.toBeInTheDocument()
  expect(getComputedStyle(documentElement).overflowY).toBe("visible")
})

describe("its place", () => {
  test("on a phone it touches the bottom and both sides", async () => {
    await resize(390, 844)
    await open()
    finishMoving()
    const { left, right, bottom, top } = getPanel().getBoundingClientRect()
    expect([left, right, bottom]).toEqual([0, 390, 844])
    expect(top).toBeGreaterThan(400)
  })

  test("on a computer it is in the middle", async () => {
    await resize(1440, 900)
    await open()
    finishMoving()
    const { left, right, bottom, top, width } = getPanel().getBoundingClientRect()
    expect(width).toBe(616)
    expect(left).toBeCloseTo(1440 - right, 0)
    expect(top).toBeCloseTo(900 - bottom, 0)
  })

  for (const [width, height] of [
    [320, 568],
    [390, 400],
    [1024, 500],
  ] as const) {
    test(`with a long content at ${width}x${height}, only the middle scrolls`, async () => {
      await resize(width, height)
      await open({ lines: 60 })
      finishMoving()
      const last = dialog.getByText("Linha 60", { exact: true })
      await expect.element(last).not.toBeInViewport()
      for (const part of [closeButton, input, save]) {
        await expect.element(part).toBeInViewport({ ratio: 1 })
      }
      last.element().scrollIntoView()
      await expect.element(last).toBeInViewport({ ratio: 1 })
      for (const part of [closeButton, save]) {
        await expect.element(part).toBeInViewport({ ratio: 1 })
      }
      expect(last.element().getBoundingClientRect().bottom).toBeLessThanOrEqual(
        save.element().getBoundingClientRect().top
      )
    })
  }
})

/** How much of the end of what is in sight fades. */
const getFade = () => dialog.getByTestId("fade").element().clientHeight

test("the content fades before the button, and more while there is more below", async () => {
  await resize(360, 780)
  await open({ lines: 60 })
  finishMoving()
  await expect.poll(getFade).toBe(40)
  const last = dialog.getByText("Linha 60", { exact: true })
  last.element().scrollIntoView()
  await expect.poll(getFade).toBe(24)
  // At the end, the fade covers only the space above the button.
  const space =
    save.element().getBoundingClientRect().top - last.element().getBoundingClientRect().bottom
  expect(space).toBeGreaterThanOrEqual(24)
})

/** Where the opening or the closing is after `ms`, held there. */
function holdAt(ms: number) {
  const animations = getDialog().getAnimations({ subtree: true })
  for (const animation of animations) {
    animation.pause()
    animation.currentTime = ms
  }
  const { top, width } = getPanel().getBoundingClientRect()
  const { opacity } = getComputedStyle(getDialog())
  return { count: animations.length, opacity: Number(opacity), top, width }
}

describe("the movement", () => {
  test("on a phone the sheet comes from below, and goes back", async () => {
    await resize(390, 844)
    await renderScreen()
    press(openButton)
    await expect.poll(() => holdAt(0).count).toBeGreaterThan(1)
    expect(holdAt(0)).toMatchObject({ opacity: 0, top: 844 })
    const middle = holdAt(60)
    finishMoving()
    const { top } = getPanel().getBoundingClientRect()
    expect(middle.top).toBeLessThan(844)
    expect(middle.top).toBeGreaterThan(top)
    expect(middle.opacity).toBeGreaterThan(0)
    expect(middle.opacity).toBeLessThan(1)

    press(closeButton)
    await expect.poll(() => holdAt(0).count).toBeGreaterThan(1)
    expect(holdAt(0).top).toBeCloseTo(top, 0)
    expect(holdAt(60).top).toBeGreaterThan(top)
    finishMoving()
    await expect.element(dialog).not.toBeInTheDocument()
  })

  test("on a computer the window grows a little", async () => {
    await resize(1440, 900)
    await renderScreen()
    press(openButton)
    await expect.poll(() => holdAt(0).count).toBeGreaterThan(1)
    expect(holdAt(0).width).toBeCloseTo(616 * 0.96, 0)
    expect(holdAt(60).width).toBeLessThan(616)
    finishMoving()
    expect(getPanel().getBoundingClientRect().width).toBeCloseTo(616, 0)
  })

  test("closing halfway through the opening goes back from there", async () => {
    await resize(390, 844)
    await renderScreen()
    press(openButton)
    await expect.poll(() => holdAt(40).count).toBeGreaterThan(1)
    const middle = holdAt(40)
    press(closeButton)
    await expect.poll(() => getDialog().open).toBe(false)
    expect(holdAt(0).top).toBeCloseTo(middle.top, 0)
    expect(holdAt(0).opacity).toBeCloseTo(middle.opacity, 1)
    finishMoving()
    await expect.element(dialog).not.toBeInTheDocument()
  })

  test("while it closes, it takes no tap and submits nothing", async () => {
    const onSubmit = vi.fn()
    await open({ onSubmit })
    finishMoving()
    press(closeButton)
    await expect.poll(() => holdAt(10).count).toBeGreaterThan(0)
    const { x, y } = behind.element().getBoundingClientRect()
    expect(document.elementFromPoint(x + 20, y + 20)).toBe(behind.element())
    getPanel().requestSubmit()
    expect(onSubmit).not.toHaveBeenCalled()
    finishMoving()
    await expect.element(dialog).not.toBeInTheDocument()
  })

  test("does not exist for who prefers less motion", async () => {
    await preferReducedMotion()
    await renderScreen()
    press(openButton)
    await expect.element(dialog).toBeVisible()
    expect(getDialog().getAnimations({ subtree: true })).toEqual([])
    press(closeButton)
    await expect.element(dialog).not.toBeInTheDocument()
  })
})

/** The button of the page is where the one of the dialog was. */
function Saving({ onTap }: { onTap: () => void }) {
  const [isOpen, setIsOpen] = useState(true)
  const handle = useRef<DialogHandle>(null)
  return (
    <>
      <button type="button" className="fixed inset-0" onClick={onTap}>
        Mais
      </button>
      {isOpen && (
        <Dialog
          ref={handle}
          title="Renomear marmita"
          action={
            <Button type="submit" variant="primary">
              Salvar
            </Button>
          }
          onSubmit={() => handle.current?.close()}
          onClosed={() => setIsOpen(false)}
        >
          <input aria-label="Nome" />
        </Dialog>
      )}
    </>
  )
}

/** What a finger or a mouse sends to what is there, without the waiting of a real click. */
function tap(x: number, y: number) {
  const target = document.elementFromPoint(x, y)
  if (!target) throw new Error("the point is outside the screen")
  for (const type of ["mousedown", "click"]) {
    target.dispatchEvent(
      new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, detail: 1 })
    )
  }
}

describe("a double tap on its button", () => {
  test("does not reach the page, which takes any other tap", async () => {
    // Without the movement the dialog is gone at once.
    await preferReducedMotion()
    const onTap = vi.fn()
    await render(
      <ToastProvider>
        <Saving onTap={onTap} />
      </ToastProvider>
    )
    await expect.element(dialog).toBeVisible()
    const { left, top, width, height } = save.element().getBoundingClientRect()
    const [x, y] = [left + width / 2, top + height / 2]
    tap(x, y)
    expect(getDialog().open).toBe(false)
    tap(x + 5, y - 5)
    expect(onTap).not.toHaveBeenCalled()
    tap(x, y - 100)
    expect(onTap).toHaveBeenCalledTimes(1)
    press(page.getByRole("button", { name: "Mais", exact: true }))
    expect(onTap).toHaveBeenCalledTimes(2)
    await expect
      .poll(() => {
        tap(x, y)
        return onTap.mock.calls.length
      })
      .toBeGreaterThan(2)
  })
})

describe("a toast", () => {
  test("shows inside it, above the content, and its X works", async () => {
    await open()
    await save.click()
    await expect.element(toast).toMatchTextContent(NOT_SAVED)
    expect(getDialog().contains(toast.element())).toBe(true)
    // What a finger there touches is the toast, and not the panel or the page.
    const { left, width, top, height } = toast.element().getBoundingClientRect()
    const touched = document.elementFromPoint(left + width / 2, top + height / 2)
    expect(toast.element().contains(touched)).toBe(true)
    expect(toast.element().getBoundingClientRect().bottom).toBeLessThan(
      save.element().getBoundingClientRect().top
    )
    await expectEnoughContrast()
    await closeToast.click()
    await expect.element(toast).not.toBeInTheDocument()
    expect(getDialog().open).toBe(true)
  })

  test("that was already there moves into it, and back to the page after", async () => {
    await renderScreen()
    await behind.click()
    await expect.element(toast).toBeVisible()
    const isInside = () => toast.element().closest("dialog") !== null
    expect(isInside()).toBe(false)
    await openButton.click()
    await expect.poll(isInside).toBe(true)
    await closeButton.click()
    await expect.element(dialog).not.toBeInTheDocument()
    await expect.element(toast).toBeVisible()
    await closeToast.click()
    await expect.element(toast).not.toBeInTheDocument()
  })
})
