import handler from "@tanstack/react-start/server-entry"
import { paraglideMiddleware } from "./paraglide/server.js"

// Pages are prerendered in parallel, and the middleware gives each one its own language.
// The router's rewrite already translates the URL, so the handler gets the original request.
export default {
  fetch: (request: Request) => paraglideMiddleware(request, () => handler.fetch(request)),
}
