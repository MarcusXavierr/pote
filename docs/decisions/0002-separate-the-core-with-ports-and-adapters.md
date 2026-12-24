---
status: accepted
date: 2026-12-23
decision-makers: Marcus Xavier
---

# Separate the core with ports and adapters

## Context and Problem Statement

The calorie math and the rule that rebalances portions are the heart of Pote. Storage is Local Storage today and may become an API, and a React Native app is a possibility. How should the code be organized so those changes do not reach the rules?

## Decision Drivers

* The portion rules must be testable without a browser.
* Replacing Local Storage with an API must not touch the screens.
* A mobile app may reuse the rules, but it is not planned yet.
* This is a small project, so ceremony has a real cost.

## Considered Options

* Ports and adapters inside one package
* Folders per screen, with hooks reading storage directly
* Monorepo with the core as its own package

## Decision Outcome

Chosen option: "Ports and adapters inside one package", because it isolates the rules now and leaves the monorepo as a folder move if the mobile app happens.

The layers are `src/core/domain` (pure rules), `src/core/ports` (interfaces the app needs), `src/adapters` (implementations of the ports), and `src/ui` with `src/routes` (React). `src/router.tsx` is the composition root, the one place that picks the adapters. A port exists only for something that leaves the app, such as saved data or the food catalog.

### Consequences

* Good, because the domain runs under `node --test` with no DOM and no mocks.
* Good, because changing the data source means writing one adapter.
* Bad, because each port will have a single real adapter for a while, which is indirection paid in advance.
* Bad, because a small feature touches several folders instead of one.
* Bad, because only `core` would carry over to React Native. Every screen would still be rewritten.

### Confirmation

Oxlint fails when a layer imports one it must not know, or when `core` uses browser globals. The rules are in the `overrides` of `oxlint.config.ts`.

## Pros and Cons of the Options

### Ports and adapters inside one package

* Good, because the boundaries cost a lint rule, not build tooling.
* Bad, because the boundary is a convention enforced by lint, weaker than a package boundary.

### Folders per screen, with hooks reading storage directly

* Good, because it has the fewest files and everything about a screen sits together.
* Bad, because storage details leak into hooks, so moving to an API means revisiting each screen.

### Monorepo with the core as its own package

* Good, because the package boundary makes a wrong import impossible to resolve.
* Good, because a mobile app could depend on the core right away.
* Bad, because it adds workspace configuration for a second app that may never exist.
