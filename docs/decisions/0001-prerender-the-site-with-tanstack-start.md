---
status: accepted
date: 2026-12-23
decision-makers: Marcus Xavier
---

# Prerender the site with TanStack Start

## Context and Problem Statement

Pote is an interactive app (search foods, adjust grams, watch the calories change) that has to load fast, be indexable by search engines, and run on S3 + CloudFront with no application server. Which framework produces that from a React + Vite codebase?

## Decision Drivers

* The first paint must not wait for JavaScript.
* Pages must carry their own title, description and content in the HTML.
* Hosting is static files only.
* Most screens are interactive, so the app part matters more than the content part.

## Considered Options

* TanStack Start with static prerendering
* Vite SPA with TanStack Router
* Astro with React islands

## Decision Outcome

Chosen option: "TanStack Start with static prerendering", because it is the only one that writes complete HTML for every route at build time and still behaves as a single React app with typed client-side navigation.

### Consequences

* Good, because every known route is a real HTML file, so the page shows up before React loads.
* Good, because future per-food pages can come out of the same project.
* Bad, because components also render at build time, where Local Storage does not exist. User data can only appear after hydration, so every screen that shows it needs a loading or empty state.
* Bad, because URLs that only exist in one browser cannot be prerendered. They must be query parameters on a prerendered page, such as `/?marmita=abc123`, not path segments.
* Bad, because CloudFront needs a function that maps `/marmitas` to `/marmitas/index.html`, and an error response that serves `404.html`.
* Bad, because we depend on a full framework and its build plugin while using a fraction of it; server functions and server routes are off the table without a server.

### Confirmation

The e2e tests build the site, serve only the static files with CloudFront's URL rules (`tools/serve-dist.ts`), and check each known page with JavaScript disabled.

## Pros and Cons of the Options

### TanStack Start with static prerendering

* Good, because it includes TanStack Router, so routing is the same as in the SPA option.
* Good, because a server can be added later without changing frameworks.
* Bad, because hydration mismatches become a possible class of bug.

### Vite SPA with TanStack Router

* Good, because it is the smallest setup and nothing runs outside the browser.
* Good, because one fallback to `index.html` covers every URL.
* Bad, because the HTML arrives empty, which delays the first paint and weakens SEO.

### Astro with React islands

* Good, because it ships the least JavaScript for content pages.
* Neutral, because it would be the better choice if Pote were mostly content.
* Bad, because the builder screen would be one large island, and sharing state across pages and islands takes extra work.
