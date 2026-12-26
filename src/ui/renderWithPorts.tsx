import { QueryClientProvider } from "@tanstack/react-query"
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterContextProvider,
} from "@tanstack/react-router"
import type { ReactNode } from "react"
import { render } from "vitest-browser-react"
import { AnimationProvider } from "./animation"
import { DeletedLunchboxesProvider } from "./lunchboxes/DeletedLunchboxes"
import { parsePlainSearch, stringifyPlainSearch } from "./plainSearch"
import { type Ports, PortsProvider } from "./ports"
import { PotProvider } from "./pot/PotProvider"
import { createQueryClient } from "./queryClient"
import { ToastProvider } from "./Toast"

const EMPTY_PORTS: Ports = {
  goalsStore: { read: async () => null, save: async () => {} },
  foodCatalog: { sources: [], load: async () => [] },
  potDraftStore: { read: async () => null, save: async () => {} },
  lunchboxStore: {
    read: async () => ({ lunchboxes: [], damaged: 0 }),
    save: async () => "saved",
    change: async () => "missing",
    remove: async () => async () => "saved",
  },
}

/** Only for the links and the pot to have an address: the screen is what the test gives, and not a page. */
function createTestRouter(address: string) {
  const root = createRootRoute()
  const router = createRouter({
    routeTree: root.addChildren([createRoute({ getParentRoute: () => root, path: "/" })]),
    history: createMemoryHistory({ initialEntries: [address] }),
    parseSearch: parsePlainSearch,
    stringifySearch: stringifyPlainSearch,
  })
  // `RouterProvider` does this, and there is none here.
  router.history.subscribe(() => void router.load())
  return router
}

/**
 * Renders with everything the app and its pages put around a screen, and these ports instead of the adapters. The
 * ports left out have nothing in them. It gives the history, which has the address.
 */
export async function renderWithPorts(screen: ReactNode, ports: Partial<Ports>, address = "/") {
  const router = createTestRouter(address)
  const { unmount } = await render(
    <RouterContextProvider router={router}>
      <QueryClientProvider client={createQueryClient()}>
        <PortsProvider ports={{ ...EMPTY_PORTS, ...ports }}>
          <AnimationProvider>
            <ToastProvider>
              <DeletedLunchboxesProvider>
                <PotProvider>{screen}</PotProvider>
              </DeletedLunchboxesProvider>
            </ToastProvider>
          </AnimationProvider>
        </PortsProvider>
      </QueryClientProvider>
    </RouterContextProvider>
  )
  return { unmount, history: router.history }
}
