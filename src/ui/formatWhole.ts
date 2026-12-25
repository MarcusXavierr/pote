import { formatNumber } from "../core/domain/numbers"
import { getLocale } from "../paraglide/runtime.js"

/** Rounds to a whole number and writes it in the language of the page. Only while rendering or later. */
export const formatWhole = (value: number) => formatNumber(value, getLocale())
