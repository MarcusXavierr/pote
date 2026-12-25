import { createContext, type ReactNode, useContext } from "react"
import type { FoodCatalog } from "../core/ports/FoodCatalog"
import type { GoalsStore } from "../core/ports/GoalsStore"
import type { LunchboxStore } from "../core/ports/LunchboxStore"
import type { PotDraftStore } from "../core/ports/PotDraftStore"

/** What the interface needs from outside the app. `src/router.tsx` picks each one. */
export type Ports = {
  goalsStore: GoalsStore
  foodCatalog: FoodCatalog
  potDraftStore: PotDraftStore
  lunchboxStore: LunchboxStore
}

const PortsContext = createContext<Ports | null>(null)

export function PortsProvider({ ports, children }: { ports: Ports; children: ReactNode }) {
  return <PortsContext value={ports}>{children}</PortsContext>
}

export function usePorts() {
  const ports = useContext(PortsContext)
  if (!ports) throw new Error("usePorts needs a PortsProvider above it")
  return ports
}
