import { QueryClientProvider } from "@tanstack/react-query"
import { createRouter } from "@tanstack/react-router"
import { createFoodCatalog } from "./adapters/foodCatalog"
import { sources } from "./adapters/foods.json"
import foodsUrl from "./adapters/foods.json?url"
import { createGoalsStore } from "./adapters/goalsStore"
import { createLunchboxStore } from "./adapters/lunchboxStore"
import { createPotDraftStore } from "./adapters/potDraftStore"
import { deLocalizeUrl, localizeUrl } from "./paraglide/runtime.js"
import { routeTree } from "./routeTree.gen"
import { parsePlainSearch, stringifyPlainSearch } from "./ui/plainSearch"
import { type Ports, PortsProvider } from "./ui/ports"
import { createQueryClient } from "./ui/queryClient"

export function getRouter() {
  const queryClient = createQueryClient()
  const ports: Ports = {
    goalsStore: createGoalsStore(),
    foodCatalog: createFoodCatalog({ url: foodsUrl, sources: Object.values(sources) }),
    potDraftStore: createPotDraftStore(),
    lunchboxStore: createLunchboxStore(),
  }

  return createRouter({
    routeTree,
    // Routes keep their Portuguese path. Only the address bar and the links change with the language.
    rewrite: {
      input: ({ url }) => deLocalizeUrl(url),
      output: ({ url }) => localizeUrl(url),
    },
    parseSearch: parsePlainSearch,
    stringifySearch: stringifyPlainSearch,
    scrollRestoration: true,
    defaultPreload: "intent",
    defaultViewTransition: true,
    Wrap: ({ children }) => (
      <QueryClientProvider client={queryClient}>
        <PortsProvider ports={ports}>{children}</PortsProvider>
      </QueryClientProvider>
    ),
  })
}
