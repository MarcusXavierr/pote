import { createFileRoute } from "@tanstack/react-router"
import { NotFound } from "../ui/NotFound"

// Catches every unknown URL. 404.html is prerendered from this route.
export const Route = createFileRoute("/$")({
  head: () => ({
    meta: [{ title: "Página não encontrada · Pote" }, { name: "robots", content: "noindex" }],
  }),
  component: NotFound,
})
