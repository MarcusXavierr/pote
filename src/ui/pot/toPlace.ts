import type { Block } from "../../core/domain/potLayout"

const toPercent = (fraction: number) => `${fraction * 100}%`

/** The place of a block in CSS. The tray is fluid, so nothing is in pixels. */
export const toPlace = ({ left, top, width, height }: Block) => ({
  left: toPercent(left),
  top: toPercent(top),
  width: toPercent(width),
  height: toPercent(height),
})
