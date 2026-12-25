import { useAnimate } from "motion/react"
import { useEffect, useLayoutEffect, useRef } from "react"
import { getEnterTransition, prefersLessMotion } from "../animation"

/**
 * When a row enters or leaves a list, the others slide to their new place, and the box around the list grows or
 * shrinks with them. A new change starts from what is on the screen, so nothing waits. A row that is leaving is
 * `inert` and out of the flow, and stays where it was.
 *
 * `ids` are the rows, in order. The first render does not animate.
 */
export function useSlidingRows<Box extends HTMLElement>(ids: readonly string[]) {
  const [list, animate] = useAnimate<HTMLUListElement>()
  const box = useRef<Box>(null)
  /** Where things were before React changed the page, without the movement. */
  const last = useRef<Places>(null)
  const lastKey = useRef<string>(null)
  const resizing = useRef<ReturnType<typeof animate>>(null)
  const key = ids.join(" ")

  // No dependencies: a change of grams can make a row taller, and the next slide starts from there.
  useLayoutEffect(() => {
    if (!box.current) return
    const before = last.current
    const isSame = lastKey.current === key
    lastKey.current = key
    if (!before || isSame) {
      last.current = measure(box.current, list.current)
      return
    }

    const element = box.current
    // While it still moves, the screen shows less or more than the last height.
    const oldHeight = element.style.height ? element.getBoundingClientRect().height : before.height
    resizing.current?.stop()
    resizing.current = null
    element.style.height = ""
    const after = measure(element, list.current)
    last.current = after
    resize(element, oldHeight, after.height)
    for (const row of list.current.children) {
      if (row instanceof HTMLElement) slide(row, before.tops.get(row), after.tops)
    }
  })

  // The window can change the size of the rows without React.
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      if (box.current) last.current = measure(box.current, list.current)
    })
    observer.observe(list.current)
    return () => observer.disconnect()
  }, [list])

  function resize(element: HTMLElement, from: number, to: number) {
    // Motion would write the last height after this lets go of it, and the box would keep it.
    if (prefersLessMotion() || Math.abs(from - to) < 1) return
    element.style.height = `${from}px`
    const current = animate(element, { height: [from, to] }, getEnterTransition())
    resizing.current = current
    void current.then(() => {
      if (resizing.current !== current) return
      element.style.height = ""
      last.current = measure(element, list.current)
    })
  }

  function slide(row: HTMLElement, lastTop: number | undefined, tops: Places["tops"]) {
    if (lastTop === undefined) return
    if (row.inert) {
      // Out of the flow, it would follow the rows above it.
      row.style.top = `${lastTop}px`
      tops.set(row, lastTop)
      return
    }
    row.style.top = ""
    // Motion would jump to a 0 that it already has, and not write it: the row would stay where the slide starts.
    if (prefersLessMotion()) return
    const movement = getMovement(row)
    const from = lastTop + movement - (tops.get(row) ?? lastTop)
    if (Math.abs(from) < 1 && movement === 0) return
    row.style.transform = `translateY(${from}px)`
    animate(row, { y: [from, 0] }, getEnterTransition())
  }

  return { list, box }
}

type Places = { tops: Map<HTMLElement, number>; height: number }

function measure(box: HTMLElement, list: HTMLElement): Places {
  const listTop = list.getBoundingClientRect().top
  const rows = [...list.children].filter((row) => row instanceof HTMLElement)
  return {
    height: box.getBoundingClientRect().height,
    tops: new Map(
      rows.map((row) => [row, row.getBoundingClientRect().top - listTop - getMovement(row)])
    ),
  }
}

/** How far the animation has the row from its place now. */
const getMovement = (row: HTMLElement) => new DOMMatrix(getComputedStyle(row).transform).f
