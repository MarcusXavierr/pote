---
status: accepted
date: 2026-12-23
decision-makers: Marcus Xavier
---

# Keep user data in Local Storage behind TanStack Query

## Context and Problem Statement

Pote saves lunchboxes, goals and the pot being edited. The first version has no accounts and no backend, but an API may come later. Where does user data live, and how do the screens read it?

## Decision Drivers

* No backend in the first version.
* Moving to an API later should not rewrite the screens.
* The data is small: a few dozen lunchboxes and one set of goals.

## Considered Options

* Local Storage behind asynchronous ports, read through TanStack Query
* Zustand with its persistence middleware
* IndexedDB
* A backend from the first version

## Decision Outcome

Chosen option: "Local Storage behind asynchronous ports, read through TanStack Query", because the screens will be written from the start to handle loading, errors and invalidation the way an API needs, so only the adapter changes later.

Query holds saved data only. The pot being edited is component state in a reducer, since undo and rebalancing are not server concerns.

### Consequences

* Good, because replacing the storage does not change the hooks or the screens.
* Good, because there is no second state library to learn or ship.
* Bad, because the data exists in one browser. There is no sync, and clearing site data erases everything.
* Bad, because Safari can delete script-written storage after seven days of browser use without a visit to the site, so an occasional user can lose saved lunchboxes.
* Bad, because reads become asynchronous even though Local Storage is synchronous, so screens need a loading state they would not otherwise have.
* Bad, because stored data outlives releases. Each stored value needs a version number and a migration when its shape changes.

### Confirmation

`localStorage` appears only in `src/adapters`. Lint already blocks it in `src/core`; elsewhere it is checked in review. Queries and mutations use `networkMode: "always"`, set in `src/router.tsx`, so they do not pause offline.

## Pros and Cons of the Options

### Local Storage behind asynchronous ports, read through TanStack Query

* Good, because the asynchronous interface matches a future API.
* Neutral, because Query's caching and retries bring little while the data is local.

### Zustand with its persistence middleware

* Good, because it is the least code for local-only data, with synchronous reads.
* Bad, because an API would bring loading, error and cache handling that would have to be built or replaced by Query anyway.

### IndexedDB

* Good, because it handles far more data and does not block the main thread.
* Bad, because its API is heavier and the data here is tiny.
* Neutral, because Safari's deletion rule applies to it as well.

### A backend from the first version

* Good, because data would survive a lost device and sync between devices.
* Bad, because it adds accounts, hosting and privacy duties before anyone uses the product.

## More Information

Revisit when accounts, sync, or lost data become a real complaint. The layers come from [ADR-0002](0002-separate-the-core-with-ports-and-adapters.md).
