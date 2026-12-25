import { useAnimate } from "motion/react"
import { useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { getEnterTransition, getExitTransition } from "../animation"

/**
 * One open line at a time, in a list of `<li>`. `toggle` animates the lines that change, while the
 * tapped one stays under the finger. A new tap redirects what is moving.
 *
 * Inside a line, `[data-text]` and `[data-swatch]` go from their old place to the new one. Text never
 * stretches: it takes its final size and line breaks at once. With `data-text="end"`, the place of a part is
 * that of its right edge.
 */
export function useOpenLine(first: string | undefined) {
  const [openId, setOpenId] = useState(first)
  const [root, animate] = useAnimate<HTMLDivElement>()
  const stop = useRef(() => {})
  useEffect(() => () => stop.current(), [])

  function toggle(id: string, button: HTMLElement) {
    stop.current()
    const change = () => flushSync(() => setOpenId(id === openId ? undefined : id))
    stop.current = slide({ root: root.current, button, change, animate })
  }

  return { openId, root, toggle }
}

type Slide = {
  root: HTMLElement
  button: HTMLElement
  /** Puts the lines in their final state at once. */
  change: () => void
  animate: ReturnType<typeof useAnimate>[1]
}

/** Returns how to stop caring about it, before another slide starts from what is on the screen. */
function slide({ root, button, change, animate }: Slide) {
  const lines = [...root.querySelectorAll("li")]
  const before = lines.map(measure)
  const oldHeight = root.offsetHeight
  const { scrollY } = window
  const place = keepInPlace(button, lines)

  change()
  for (const line of lines) line.style.height = ""
  const after = lines.map(measure)
  // While one line closes faster than the other opens, the page would get shorter and scroll.
  root.style.minHeight = `${Math.min(oldHeight, root.offsetHeight)}px`

  const running = lines.flatMap((line, index) => {
    const [from, to] = [before[index], after[index]]
    if (!from || !to || from.height === to.height) return []
    line.style.height = `${from.height}px`
    const transition = to.height > from.height ? getEnterTransition() : getExitTransition()
    return [
      animate(line, { height: [from.height, to.height] }, transition),
      ...to.parts.map(({ part, home: { x, y, width } }, position) => {
        const old = from.parts[position]?.seen ?? { x, y, width }
        const scale = part.dataset.swatch === undefined ? 1 : old.width / width
        const path = { x: [old.x - x, 0], y: [old.y - y, 0], scale: [scale, 1] }
        return animate(part, path, getEnterTransition())
      }),
    ]
  })

  // Measuring the final state can make the page shorter for a moment, and then the browser scrolls it.
  window.scrollTo({ top: scrollY, behavior: "instant" })

  let isCurrent = true
  void Promise.all(running).then(() => {
    if (!isCurrent) return
    for (const line of lines) line.style.height = ""
    root.style.minHeight = ""
    // Without movement, this comes before the first frame.
    place.keep()
    place.letGo()
  })
  return () => {
    isCurrent = false
    place.letGo()
  }
}

/**
 * The height of a line and where its parts are in it: `seen` is on the screen, and `home` is without the
 * movement that is still running, which a new one replaces.
 */
function measure(line: HTMLElement) {
  const { top, left, height } = line.getBoundingClientRect()
  const parts = [...line.querySelectorAll<HTMLElement>("[data-text], [data-swatch]")]
  return {
    height,
    parts: parts.map((part) => {
      const box = part.getBoundingClientRect()
      const edge = part.dataset.text === "end" ? box.right : box.left
      const seen = { x: edge - left, y: box.top - top, width: box.width }
      const { a: scale, e: movedX, f: movedY } = new DOMMatrix(getComputedStyle(part).transform)
      const home = { x: seen.x - movedX, y: seen.y - movedY, width: seen.width / scale }
      return { part, seen, home }
    }),
  }
}

/** Scrolls the page by what the lines above the button grow or shrink, in the frame they do it. */
function keepInPlace(button: HTMLElement, lines: HTMLElement[]) {
  const page = document.documentElement
  const getTop = () => button.getBoundingClientRect().top + window.scrollY
  let top = getTop()
  let owed = 0
  const keep = () => {
    const now = getTop()
    owed += now - top
    top = now
    const { scrollY } = window
    window.scrollBy({ top: owed, behavior: "instant" })
    owed -= window.scrollY - scrollY
    // Less than a pixel is rounding. More is the end of the page, where there is nothing to scroll.
    if (Math.abs(owed) >= 1) owed = 0
  }
  // It runs after the layout of each frame and before the paint.
  const observer = new ResizeObserver(keep)
  for (const line of lines) observer.observe(line)
  // The browser's own correction would add to this one.
  page.style.overflowAnchor = "none"
  const letGo = () => {
    observer.disconnect()
    page.style.overflowAnchor = ""
  }
  return { keep, letGo }
}
