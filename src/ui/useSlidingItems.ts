import { useAnimate } from "motion/react"
import { useEffect, useLayoutEffect, useRef } from "react"
import { getEnterTransition, prefersLessMotion } from "./animation"

/**
 * When an item enters or leaves a list, in one column or in several, the others slide to their new place, and the
 * box around the list grows or shrinks with them. A new change starts from what is on the screen, so nothing
 * waits. An item that is leaving has to be `inert` and `absolute`, in a list that is `relative`, and stays where it
 * was.
 *
 * `ids` are the items, in order. The first render does not animate.
 */
export function useSlidingItems<Box extends HTMLElement>(ids: readonly string[]) {
  const [list, animate] = useAnimate<HTMLUListElement>()
  const box = useRef<Box>(null)
  /** Where things were before React changed the page, without the movement. */
  const last = useRef<Places>(null)
  const lastKey = useRef<string>(null)
  const resizing = useRef<ReturnType<typeof animate>>(null)
  const key = ids.join(" ")

  // No dependencies: a change of grams can make an item taller, and the next slide starts from there.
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
    for (const item of list.current.children) {
      if (item instanceof HTMLElement) slide(item, before.items.get(item), after.items)
    }
  })

  // The window can change the size of the items without React.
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

  function slide(item: HTMLElement, before: Place | undefined, after: Places["items"]) {
    if (!before) return
    if (item.inert) {
      // Out of the flow, it would follow the items above it and lose the size that the list gave it.
      setPlace(item, before)
      after.set(item, before)
      return
    }
    setPlace(item, undefined)
    // Motion would jump to a 0 that it already has, and not write it: the item would stay where the slide starts.
    if (prefersLessMotion()) return
    const movement = getMovement(item)
    const { left, top } = after.get(item) ?? before
    const x = before.left + movement.x - left
    const y = before.top + movement.y - top
    const isStill = movement.x === 0 && movement.y === 0
    if (isStill && Math.abs(x) < 1 && Math.abs(y) < 1) return
    item.style.transform = `translate(${x}px, ${y}px)`
    animate(item, { x: [x, 0], y: [y, 0] }, getEnterTransition())
  }

  return { list, box }
}

const SIDES = ["left", "top", "width", "height"] as const
type Place = Record<(typeof SIDES)[number], number>
type Places = { items: Map<HTMLElement, Place>; height: number }

/** Undefined gives the item back to the flow of the list. */
function setPlace(item: HTMLElement, place: Place | undefined) {
  for (const side of SIDES) item.style[side] = place ? `${place[side]}px` : ""
}

function measure(box: HTMLElement, list: HTMLElement): Places {
  const listBox = list.getBoundingClientRect()
  const items = [...list.children].filter((item) => item instanceof HTMLElement)
  return {
    height: box.getBoundingClientRect().height,
    items: new Map(
      items.map((item) => {
        const { left, top, width, height } = item.getBoundingClientRect()
        const { x, y } = getMovement(item)
        return [item, { left: left - listBox.left - x, top: top - listBox.top - y, width, height }]
      })
    ),
  }
}

/** How far the animation has the item from its place now. */
function getMovement(item: HTMLElement) {
  const { e: x, f: y } = new DOMMatrix(getComputedStyle(item).transform)
  return { x, y }
}
