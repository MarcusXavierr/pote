import { formatNumber } from "../core/domain/numbers"
import { getLocale } from "../paraglide/runtime.js"

/** For the grams in a food: one decimal at most, in the language of the page. Only while rendering or later. */
export const formatTenth = (value: number) => formatNumber(value, getLocale(), 1)
