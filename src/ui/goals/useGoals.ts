import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { Goals } from "../../core/domain/goals"
import { usePorts } from "../ports"

const GOALS_KEY = ["goals"]

/** The saved goals. `data` is `null` when the person never saved any. */
export function useGoals() {
  const { goalsStore } = usePorts()
  return useQuery({ queryKey: GOALS_KEY, queryFn: () => goalsStore.read() })
}

export function useSaveGoals() {
  const { goalsStore } = usePorts()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (goals: Goals) => goalsStore.save(goals),
    // This also clears the error of goals that could not be read.
    onSuccess: (_, goals) => queryClient.setQueryData(GOALS_KEY, goals),
  })
}
