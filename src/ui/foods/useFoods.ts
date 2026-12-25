import { useQuery } from "@tanstack/react-query"
import { getLocale } from "../../paraglide/runtime.js"
import { usePorts } from "../ports"

/** Every food, in the language of the page. It is downloaded once and stays in memory. */
export function useFoods() {
  const { foodCatalog } = usePorts()
  const locale = getLocale()
  return useQuery({
    queryKey: ["foods", locale],
    queryFn: () => foodCatalog.load(locale),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
  })
}
