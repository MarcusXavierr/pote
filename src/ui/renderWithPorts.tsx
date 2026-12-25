import { QueryClientProvider } from "@tanstack/react-query"
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterContextProvider,
} from "@tanstack/react-router"
import type { ReactNode } from "react"
import { render } from "vitest-browser-react"
import { AnimationProvider } from "./animation"
import { DeletedLunchboxesProvider } from "./lunchboxes/DeletedLunchboxes"
import { NewLunchboxProvider } from "./lunchboxes/NewLunchbox"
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

/** Only for the links to have an address: the screen is what the test gives, and not a page. */
const createTestRouter = () =>
  createRouter({ routeTree: createRootRoute(), history: createMemoryHistory() })

/**
 * Renders with everything the app and its pages put around a screen, and these ports instead of the adapters. The
 * ports left out have nothing in them.
 */
export function renderWithPorts(screen: ReactNode, ports: Partial<Ports>) {
  return render(
    <RouterContextProvider router={createTestRouter()}>
      <QueryClientProvider client={createQueryClient()}>
        <PortsProvider ports={{ ...EMPTY_PORTS, ...ports }}>
          <AnimationProvider>
            <ToastProvider>
              <DeletedLunchboxesProvider>
                <PotProvider>
                  <NewLunchboxProvider>{screen}</NewLunchboxProvider>
                </PotProvider>
              </DeletedLunchboxesProvider>
            </ToastProvider>
          </AnimationProvider>
        </PortsProvider>
      </QueryClientProvider>
    </RouterContextProvider>
  )
}
