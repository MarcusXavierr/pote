import axe from "axe-core"
import { expect, onTestFinished } from "vitest"
import { cdp, type Locator } from "vitest/browser"

export function expectEasyToTouch(targets: Locator[]) {
  expect(targets).not.toHaveLength(0)
  for (const target of targets) {
    expect(target.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
  }
}

/** Checks every text on the screen. */
export async function expectEnoughContrast() {
  // In the middle of a transition the colors are not the ones people read.
  await Promise.allSettled(document.getAnimations().map((animation) => animation.finished))
  const { violations, incomplete, passes } = await axe.run(document.body, {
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
