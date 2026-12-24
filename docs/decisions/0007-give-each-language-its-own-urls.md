---
status: accepted
date: 2026-12-24
decision-makers: Marcus Xavier
---

# Give each language its own URLs

## Context and Problem Statement

The site has Portuguese and English ([ADR-0006](0006-translate-the-interface-with-paraglide.md)), and it is a set of HTML files with no server to choose a language per request ([ADR-0001](0001-prerender-the-site-with-tanstack-start.md)). The Portuguese pages are already live at `/`, `/marmitas` and `/metas`. How does a URL say which language the page is in?

## Decision Drivers

* The HTML must arrive in the right language, before JavaScript runs.
* Search engines must be able to index both languages.
* The Portuguese URLs that already exist must keep working.
* Someone who changes the language must not lose their goals and lunchboxes.

## Considered Options

* Portuguese without a prefix, English under `/en`
* A prefix for both languages, `/pt` and `/en`
* One URL for both languages, translated in the browser
* A subdomain for English

## Decision Outcome

Chosen option: "Portuguese without a prefix, English under `/en`", because each language gets its own HTML file and no existing URL changes.

| Page | Portuguese | English |
| --- | --- | --- |
| Builder | `/` | `/en` |
| Saved lunchboxes | `/marmitas` | `/en/lunchboxes` |
| Goals | `/metas` | `/en/goals` |

* There is one route file per page. The router translates the URL on the way in and on the way out, so the code always uses the Portuguese path.
* The URL alone decides the language. The site never redirects based on the browser's language or on an earlier visit. A language switch in the header links to the same page in the other language.
* Each page declares its language in `<html lang>` and links to its other version with `hreflang`.
* `404.html` is one file for every unknown URL, so it shows its message in both languages.

### Consequences

* Good, because both languages are complete HTML files, with their own title and description.
* Good, because the CloudFront function that maps folders to `index.html` already serves `/en/goals`.
* Good, because both languages share one origin, so they share the same Local Storage.
* Bad, because changing the language loads a new page. The pot being edited must be saved as a draft, or it is lost, and the undo history is lost anyway.
* Bad, because an English speaker who opens `/` sees Portuguese until they use the switch.
* Bad, because the localized pages must be listed for the prerender. A page left out of the list does not exist in production.
* Bad, because the two languages are not symmetrical: Portuguese is the only one without a prefix.

### Confirmation

The e2e tests open each URL of the table with JavaScript disabled and check the language, the title and the `hreflang` links. Another test changes the language and checks that the same page opens with the saved data still there.

## Pros and Cons of the Options

### Portuguese without a prefix, English under `/en`

* Good, because it favors the main audience, which is in Brazil.
* Neutral, because a third language only adds another prefix.

### A prefix for both languages, `/pt` and `/en`

* Good, because every language follows the same rule.
* Good, because `/` could send each person to their language.
* Bad, because the current URLs would need redirects, and `/` would become a page that only redirects.

### One URL for both languages, translated in the browser

* Good, because it is the least work: no localized routes and no second set of pages.
* Good, because changing the language is instant and keeps the undo history.
* Bad, because the HTML always arrives in Portuguese and changes to English after JavaScript loads.
* Bad, because search engines would only find the Portuguese version, and a link cannot say which language it opens.

### A subdomain for English

* Good, because each language could be deployed on its own.
* Bad, because Local Storage belongs to one origin, so goals and lunchboxes would not appear in the other language.
* Bad, because it needs a second address in CloudFront, or a rule that picks the folder by host.

## More Information

The [Paraglide example for TanStack Start](https://github.com/TanStack/router/tree/main/examples/react/start-i18n-paraglide) shows the URL patterns, the router rewrite and the list of localized pages.

Revisit the rule about never redirecting if many visitors use the site in English.
