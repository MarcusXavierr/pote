/** Without case, accents and punctuation: "Couve-flor, crua" → couve, flor, crua. */
export const toWords = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .match(/[\p{L}\p{N}]+/gu) ?? []
