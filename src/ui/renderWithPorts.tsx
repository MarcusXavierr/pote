import { QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { render } from "vitest-browser-react"
import { type Ports, PortsProvider } from "./ports"
import { createQueryClient } from "./queryClient"
import { ToastProvider } from "./Toast"

/** Renders with everything the app puts around a screen, and these ports instead of the adapters. */
export function renderWithPorts(screen: ReactNode, ports: Ports) {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <PortsProvider ports={ports}>
        <ToastProvider>{screen}</ToastProvider>
      </PortsProvider>
    </QueryClientProvider>
  )
}
