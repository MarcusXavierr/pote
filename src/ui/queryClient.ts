import { QueryClient } from "@tanstack/react-query"

/** The site and the component tests share these options. */
export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      // Data lives in Local Storage, so being offline must not pause anything, and reading again
      // would find the same damaged value. The foods are downloaded, and set their own `retry`.
      queries: { networkMode: "always", retry: false },
      mutations: { networkMode: "always" },
    },
  })
