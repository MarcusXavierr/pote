import { domMin, LazyMotion, MotionConfig } from "motion/react"
import type { ReactNode } from "react"

/** For what enters or moves. Nothing bounces: food blocks sit close together and would overlap. */
const MOVE = [0.2, 0, 0, 1] as const
const EXIT = [0.3, 0, 1, 1] as const

/** A phone is held closer and its distances are shorter. */
const getSeconds = (milliseconds: number) =>
  (window.matchMedia("(width < 40rem)").matches ? milliseconds * 0.8 : milliseconds) / 1000

/** For a movement that does not go through a `motion` element, which already asks this. Only in the browser. */
export const prefersLessMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

/** The transitions of the site. Only in the browser. */
export const getMoveTransition = () => ({ duration: getSeconds(280), ease: MOVE })
export const getEnterTransition = () => ({ duration: getSeconds(220), ease: MOVE })
export const getExitTransition = () => ({ duration: getSeconds(150), ease: EXIT })
/** For what enters where the others first have to make room. */
export const getLateEnterTransition = () => ({ ...getEnterTransition(), delay: getSeconds(60) })

/**
 * Goes around each page that animates, and not around the app, so the other pages do not download Motion.
 * Without it, an element that starts transparent stays transparent. Import the elements from
 * `motion/react-m`; `motion.div` from `motion/react` brings the whole library. `domMin` has no hover, tap,
 * drag or `layout`. For people who prefer less motion, nothing changes place or size gradually.
 */
export function AnimationProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domMin} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  )
}
