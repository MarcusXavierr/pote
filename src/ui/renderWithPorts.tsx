import { QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { render } from "vitest-browser-react"
import { AnimationProvider } from "./animation"
import { type Ports, PortsProvider } from "./ports"
import { createQueryClient } from "./queryClient"
import { ToastProvider } from "./Toast"

const EMPTY_PORTS: Ports = {
  goalsStore: { read: async () => null, save: async () => {} },
  foodCatalog: { sources: [], load: async () => [] },
}

/**
 * Renders with everything the app and its pages put around a screen, and these ports instead of the adapters. The
 * ports left out have nothing in them.
 */
export function renderWithPorts(screen: ReactNode, ports: Partial<Ports>) {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <PortsProvider ports={{ ...EMPTY_PORTS, ...ports }}>
        <AnimationProvider>
          <ToastProvider>{screen}</ToastProvider>
        </AnimationProvider>
      </PortsProvider>
    </QueryClientProvider>
  )
}
