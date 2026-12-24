---
status: accepted
date: 2026-12-24
decision-makers: Marcus Xavier
---

# Translate the interface with Paraglide

## Context and Problem Statement

Pote starts in Brazil and will also be used in English. Every text on the site needs both languages: labels, page titles and descriptions, error messages, and the names a screen reader announces. The pages are HTML files written at build time ([ADR-0001](0001-prerender-the-site-with-tanstack-start.md)), so the text must already be in the right language when the file is written. Which library holds the texts, and how do the components read them?

## Decision Drivers

* No text for the user is written directly in a component.
* A wrong message name or a missing parameter must fail before the deploy.
* The texts must be available, without waiting, both in the build and in the first render in the browser.
* The app has two languages and a few hundred short texts.

## Considered Options

* Paraglide
* react-i18next
* Lingui

## Decision Outcome

Chosen option: "Paraglide", because it compiles each message to a typed function that works the same in the build and in the browser, and TanStack maintains an example of it with Start, localized URLs and prerendering.

* Messages live in one JSON file per language in this repository. Portuguese is the base language. Message names are in English.
* Only `src/ui` and `src/routes` read messages. `src/core` returns data, such as an error code, and the interface turns it into text. This also applies to Zod: its default messages never reach the user.
* Numbers are not messages. They are formatted and read with the rules of the current language: `41,6 g` and `2.100` in Portuguese, `41.6 g` and `2,100` in English.
* Food names are not messages either. They come from the dataset, in `name_pt` and `name_en`.

[ADR-0007](0007-give-each-language-its-own-urls.md) defines how the URL chooses the language.

### Consequences

* Good, because a message that does not exist, or a call without its parameter, is a TypeScript error.
* Good, because messages that no page uses are left out of the JavaScript.
* Good, because there is no provider and no loading state for texts, so a translation cannot cause a hydration mismatch by arriving late.
* Bad, because each message that is used ships in both languages. With two languages the cost is small, but it grows with each new one.
* Bad, because the message functions are generated code. They must exist before the type check, the tests and the build configuration that lists the localized pages.
* Bad, because a message that exists in Portuguese and is missing in English is not a type error. We need our own check for that.
* Bad, because every component calls Paraglide functions directly, so changing the library later touches every screen. The JSON files can be converted.

### Confirmation

`npm run check` fails when the two message files do not have the same names. The e2e tests open each page in both languages. Lint blocks `src/core` from importing messages. Text written directly in a component is checked in review.

## Pros and Cons of the Options

### Paraglide

* Good, because the TanStack Router guide uses it for localized URLs, through the router's `rewrite` option.
* Neutral, because it is maintained by a company that sells translation services, but the messages are plain files in our repository and no service is required.

### react-i18next

* Good, because it is the most established option, with the most documentation and tools.
* Good, because it can load only the current language, and it falls back to another language when a text is missing.
* Bad, because messages are looked up by name at runtime, and typed names need extra configuration.
* Bad, because loading a language on demand adds a wait before the first render, which our prerendered pages would have to handle.

### Lingui

* Good, because it extracts the messages from the code, so the list of texts to translate is always complete.
* Good, because it uses the ICU format, which handles complex plurals well.
* Bad, because its usual style keeps the original text inside the component, which is what we want to avoid. Using explicit names gives up part of its advantage.
* Bad, because it needs a code transform plus extract and compile steps, and localized URLs would be ours to build.

## More Information

* [Paraglide with TanStack Start](https://paraglidejs.com/en/tanstack-start), which also explains that the default output includes every language for each message used.
* [Internationalization guide of TanStack Router](https://tanstack.com/router/latest/docs/guide/internationalization-i18n)

Revisit if the site gets several more languages, because of the size of the JavaScript.
