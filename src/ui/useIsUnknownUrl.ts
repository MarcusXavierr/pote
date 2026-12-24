import { useMatch } from "@tanstack/react-router"

export const useIsUnknownUrl = () => useMatch({ from: "/$", shouldThrow: false }) !== undefined
