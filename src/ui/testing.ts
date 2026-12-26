import axe from "axe-core"
import { frameData, MotionGlobalConfig, processFrame } from "motion/react"
import { expect, onTestFinished } from "vitest"
import { cdp, type Locator } from "vitest/browser"

export function expectEasyToTouch(targets: Locator[]) {
  expect(targets).not.toHaveLength(0)
  for (const target of targets) {
    expect(target.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
  }
}

/** For a button that is smaller than what takes the tap around its middle. */
export function expectTapArea(button: Locator, height: number) {
  const element = button.element()
  element.scrollIntoView({ block: "center" })
  const box = element.getBoundingClientRect()
  const middle = box.top + box.height / 2
  for (const y of [middle - height / 2 + 1, middle + height / 2 - 1]) {
    expect(element.contains(document.elementFromPoint(box.left + box.width / 2, y))).toBe(true)
  }
}

/** The middle of the capital letters, which is not the middle of their line. */
export function getLettersMiddle(element: Element) {
  const text = document.createRange()
  text.selectNodeContents(element)
  const context = document.createElement("canvas").getContext("2d")
  if (!context) throw new Error("no canvas")
  const { fontWeight, fontSize, fontFamily } = getComputedStyle(element)
  context.font = `${fontWeight} ${fontSize} ${fontFamily}`
  const { fontBoundingBoxAscent, actualBoundingBoxAscent } = context.measureText("M")
  return text.getBoundingClientRect().top + fontBoundingBoxAscent - actualBoundingBoxAscent / 2
}

/** Checks every text on the screen, or only in `root`, for when it covers other texts. */
export async function expectEnoughContrast(root: Element = document.body) {
  // In the middle of a movement the colors are not the ones people read, and one text can cover another.
  await finishMotion()
  await Promise.allSettled(document.getAnimations().map((animation) => animation.finished))
  const { violations, incomplete, passes } = await axe.run(root, {
    runOnly: ["color-contrast"],
  })
  expect(violations).toEqual([])
  // The texts that axe could not judge.
  expect(incomplete).toEqual([])
  // Without this, a screen where axe finds no text would pass.
  expect(passes).toHaveLength(1)
}

/** A read or a save that ends only when the test says so. */
export function createSlow<T>() {
  const listeners: ((value: T) => void)[] = []
  return {
    promise: new Promise<T>((resolve) => {
      listeners.push(resolve)
    }),
    finish: (value: T) => {
      for (const listener of listeners) listener(value)
    },
  }
}

/** Resolves when the frame is on the screen. Before that, the page has not been scrolled yet. */
export const afterPaint = () =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      const { port1, port2 } = new MessageChannel()
      port1.addEventListener("message", () => resolve(), { once: true })
      port1.start()
      port2.postMessage(null)
    })
  })

/**
 * Until the end of the test, animations only move with `nextFrame`. A slow computer then sees the same frames as a
 * fast one. CSS transitions keep the clock of the browser.
 */
export function holdMotion() {
  onTestFinished(() => {
    MotionGlobalConfig.useManualTiming = false
  })
  MotionGlobalConfig.useManualTiming = true
  processFrame(performance.now())
}

/** Shows the animations `ms` later. With 0, it shows where they start. Needs `holdMotion`. */
export async function nextFrame(ms = 1000 / 60) {
  processFrame(frameData.timestamp + ms)
  await afterPaint()
}

/** Takes the animations that are running to their end. */
async function finishMotion() {
  const wasHeld = MotionGlobalConfig.useManualTiming
  MotionGlobalConfig.useManualTiming = true
  // The end of one can start another.
  for (let second = 0; second < 3; second++) await nextFrame(1000)
  MotionGlobalConfig.useManualTiming = wasHeld
}

/** What `measure` gives where the animations start, and then in each frame. Needs `holdMotion`. */
export async function watchFrames<T>(measure: () => T, frames = 30): Promise<T[]> {
  await nextFrame(0)
  const seen = [measure()]
  for (let frame = 1; frame < frames; frame++) {
    await nextFrame()
    seen.push(measure())
  }
  return seen
}

/** Without the waiting of a real click, which would miss the first frames. */
export function press(button: Locator) {
  const element = button.element()
  if (element instanceof HTMLElement) element.click()
}

/** It starts at `from`, ends at the last value, and only goes in one direction, in small steps. */
export function expectSlide(places: number[], from: number) {
  const to = places.at(-1) ?? Number.NaN
  const direction = Math.sign(to - from)
  const steps = places
    .slice(1)
    .map((place, index) => (place - (places[index] ?? place)) * direction)
  expect(Math.abs((places[0] ?? Number.NaN) - from)).toBeLessThan(1)
  expect(Math.min(...steps)).toBeGreaterThan(-0.5)
  expect(Math.max(...steps)).toBeLessThan(Math.abs(to - from) / 2)
  expect(new Set(places.map(Math.round)).size).toBeGreaterThan(4)
}

/**
 * Call it before what closes the dialog. It resolves when the dialog starts to close, and holds it there until `finish`.
 * It lasts 150 ms, and a slow computer could miss all of it.
 */
export function holdClosing() {
  const dialog = document.querySelector("dialog")
  if (!dialog) throw new Error("no dialog is open")
  return new Promise<{ dialog: HTMLDialogElement; finish: () => void }>((resolve) => {
    const observer = new MutationObserver(() => {
      if (dialog.open) return
      observer.disconnect()
      const animations = dialog.getAnimations({ subtree: true })
      for (const animation of animations) animation.pause()
      resolve({
        dialog,
        finish: () => {
          for (const animation of animations) animation.finish()
        },
      })
    })
    observer.observe(dialog, { attributeFilter: ["open"] })
  })
}

async function emulateReducedMotion(value: "reduce" | "") {
  await cdp().send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value }],
  })
}

/** Until the end of the test. */
export async function preferReducedMotion() {
  onTestFinished(() => emulateReducedMotion(""))
  await emulateReducedMotion("reduce")
  // Motion hears about it in the next frame.
  await afterPaint()
}

/** What the browser sends when the person comes back to the tab. The saved data is read again. */
export const returnToTab = () => window.dispatchEvent(new Event("visibilitychange"))
