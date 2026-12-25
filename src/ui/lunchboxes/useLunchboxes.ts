import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useMemo } from "react"
import type { Food } from "../../core/domain/food"
import type { Lunchbox } from "../../core/domain/lunchbox"
import type { Pot } from "../../core/domain/pot"
import { restorePot } from "../../core/domain/potEditor"
import type { LunchboxStore } from "../../core/ports/LunchboxStore"
import { useFoods } from "../foods/useFoods"
import { usePorts } from "../ports"

const createQuery = (store: LunchboxStore) => ({
  queryKey: ["lunchboxes"],
  queryFn: () => store.read(),
})

/** `pot` is undefined while the foods are not here. */
export type OpenLunchbox = { lunchbox: Lunchbox; pot: Pot | undefined }

export type LunchboxesView =
  | { status: "loading" }
  /** The whole list cannot be read. */
  | { status: "unreadable" }
  | {
      status: "ready"
      /** Newest first. */
      lunchboxes: OpenLunchbox[]
      /** How many cannot be read. They stay saved. */
      damaged: number
      foods: ReadonlyMap<string, Food>
      /** The names, the colors and the numbers come from the foods, which are downloaded. */
      foodsFailed: boolean
      loadFoodsAgain: () => void
    }

/** The saved lunchboxes, each with its pot. */
export function useLunchboxes(): LunchboxesView {
  const { lunchboxStore } = usePorts()
  const { data, errorUpdateCount } = useQuery(createQuery(lunchboxStore))
  const { data: list, isError, refetch } = useFoods()
  const foods = useMemo(() => new Map(list?.map((food) => [food.id, food])), [list])

  if (!data) return { status: errorUpdateCount > 0 ? "unreadable" : "loading" }
  const opened = data.lunchboxes.map((lunchbox) => ({
    lunchbox,
    pot: restorePot(lunchbox.pot, foods)?.pot,
  }))
  // With the foods here, one without a pot has a food that does not exist.
  const lunchboxes = list ? opened.filter(({ pot }) => pot) : opened
  return {
    status: "ready",
    lunchboxes,
    damaged: data.damaged + opened.length - lunchboxes.length,
    foods,
    foodsFailed: isError,
    loadFoodsAgain: () => void refetch(),
  }
}

/** Gives what the store says: "unreadable" saved nothing. */
export function useSaveLunchbox() {
  const { lunchboxStore } = usePorts()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (lunchbox: Lunchbox) => {
      const result = await lunchboxStore.save(lunchbox)
      // So that the page opens with it. It is saved even if this fails.
      if (result === "saved") {
        await queryClient.fetchQuery(createQuery(lunchboxStore)).catch(() => undefined)
      }
      return result
    },
  })
}
