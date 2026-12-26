import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useMemo } from "react"
import type { Food } from "../../core/domain/food"
import { sortLunchboxes } from "../../core/domain/findLunchboxes"
import type { Lunchbox } from "../../core/domain/lunchbox"
import { type PotDraft, restorePot } from "../../core/domain/potEditor"
import type { LunchboxStore } from "../../core/ports/LunchboxStore"
import { useFoods } from "../foods/useFoods"
import { usePorts } from "../ports"

const createQuery = (store: LunchboxStore) => ({
  queryKey: ["lunchboxes"],
  queryFn: () => store.read(),
})

/** `draft` is its pot, ready for the builder. Undefined while the foods are not here. */
export type OpenLunchbox = { lunchbox: Lunchbox; draft: PotDraft | undefined }

export type LunchboxesView =
  | { status: "loading" }
  /** The whole list cannot be read. */
  | { status: "unreadable" }
  | {
      status: "ready"
      /** The most recent first. */
      lunchboxes: OpenLunchbox[]
      /** How many cannot be read. They stay saved. */
      damaged: number
      foods: ReadonlyMap<string, Food>
      /** When the list was last read, which is also when the person last came back to the page. */
      readAt: Date
      /** The names, the colors and the numbers come from the foods, which are downloaded. */
      foodsFailed: boolean
      loadFoodsAgain: () => void
    }

/** The saved lunchboxes, each with its pot. */
export function useLunchboxes(): LunchboxesView {
  const { lunchboxStore } = usePorts()
  const { data, dataUpdatedAt, errorUpdateCount } = useQuery(createQuery(lunchboxStore))
  const { data: list, isError, refetch } = useFoods()
  const foods = useMemo(() => new Map(list?.map((food) => [food.id, food])), [list])

  if (!data) return { status: errorUpdateCount > 0 ? "unreadable" : "loading" }
  const opened = sortLunchboxes(data.lunchboxes).map((lunchbox) => {
    const pot = restorePot(lunchbox.pot, foods)
    return { lunchbox, draft: pot && { ...pot, lunchboxId: lunchbox.id } }
  })
  // With the foods here, one without a pot has a food that does not exist.
  const lunchboxes = list ? opened.filter(({ draft }) => draft) : opened
  return {
    status: "ready",
    lunchboxes,
    damaged: data.damaged + opened.length - lunchboxes.length,
    foods,
    readAt: new Date(dataUpdatedAt),
    foodsFailed: isError,
    loadFoodsAgain: () => void refetch(),
  }
}

/** The lunchbox that a pot came from. Undefined when there is none, or when it is not in the list any more. */
export function useLunchbox(id: string | undefined): {
  lunchbox: Lunchbox | undefined
  isReading: boolean
} {
  const { lunchboxStore } = usePorts()
  const isLinked = id !== undefined
  const { data, errorUpdateCount } = useQuery({ ...createQuery(lunchboxStore), enabled: isLinked })
  return {
    lunchbox: data?.lunchboxes.find((lunchbox) => lunchbox.id === id),
    isReading: isLinked && !data && errorUpdateCount === 0,
  }
}

/** The store, for who writes in it, and `readAgain`, which shows on the pages what was written. */
export function useLunchboxStore() {
  const { lunchboxStore } = usePorts()
  const queryClient = useQueryClient()
  return useMemo(() => {
    const query = createQuery(lunchboxStore)
    return {
      lunchboxStore,
      /** Never rejects: what was written is saved even if this fails. */
      readAgain: async () => {
        // One that started before the change would bring the old list.
        await queryClient.cancelQueries(query)
        await queryClient.fetchQuery(query).catch(() => undefined)
      },
    }
  }, [lunchboxStore, queryClient])
}

type SaveOptions = {
  /** The lunchbox that the pot came from, if any. */
  original: Lunchbox | undefined
  /** For when it is not there any more, or there was none. The same in every try, so that two never save two. */
  newId: string
}

/** Saves over the lunchbox that the pot came from, or as a new one, and says which. "unreadable" saved nothing. */
export function useSaveLunchbox() {
  const { lunchboxStore, readAgain } = useLunchboxStore()

  return async (
    typed: Pick<Lunchbox, "name" | "meal" | "pot">,
    { original, newId }: SaveOptions
  ): Promise<{ id: string; isNew: boolean } | "unreadable"> => {
    const now = new Date().toISOString()
    const update = original
      ? await lunchboxStore.change(original.id, { ...typed, lastUsedAt: now })
      : "missing"
    // Another tab can have deleted it since the screen read the list.
    const isNew = !original || update === "missing"
    const result = isNew
      ? await lunchboxStore.save({ ...typed, id: newId, savedAt: now, lastUsedAt: null })
      : update
    if (result === "unreadable") return result
    await readAgain()
    return { id: isNew ? newId : original.id, isNew }
  }
}
