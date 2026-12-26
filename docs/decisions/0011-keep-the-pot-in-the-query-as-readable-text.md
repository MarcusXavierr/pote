---
status: accepted
date: 2026-12-25
decision-makers: Marcus Xavier
---

# Keep the pot in the query, as readable text

## Context and Problem Statement

People want to send a lunchbox to somebody else, but a pot exists only in the browser that built it. There is no account and no server ([ADR-0001](0001-prerender-the-site-with-tanstack-start.md), [ADR-0003](0003-keep-user-data-in-local-storage-behind-tanstack-query.md)). If the address of the builder has the pot, copying it is enough to share. Once people have sent links, the format can never stop working. Where in the address does the pot go, and how is it written?

## Decision Drivers

* A link sent today must open the same pot in years.
* The site is only static files.
* The text comes from anybody, so a wrong one must be easy to refuse.
* People see the address, and paste it in messengers that cut or change strange characters.

## Considered Options

* Readable text in the query
* Compressed JSON in the query
* Readable text in the fragment, after `#`
* A short link, with the pot on a server

## Decision Outcome

Chosen option: "Readable text in the query", because it is short, needs no server and no library, and one regular expression says what is valid.

* The parameter is `m`: `560.t410-148.t3-100` is 560 kcal, 148 g of the food `taco:410` and 100 g of `taco:3`, in the order of the list. `t` is `taco` and `u` is `usda`.
* `src/core/domain/potLink.ts` is the only module that knows the format.
* A link is opened whole or refused whole. An unknown or repeated food, a number out of the limits, or anything that the format does not have refuses it. The reader never skips a part, because half a lunchbox would be worse than a message.
* A link has at most 100 foods. Dividing the calories gets slow with hundreds of them, and a pot from a link can become the draft, which every visit opens.
* It has no name, no meal and no id of a lunchbox, which belong to the person who saved it.

The format can grow only with what today's reader refuses: a new letter for a new source, a new ending after the grams of a food (`t410-148-…`), a new part, or, for a change that does not fit, a text that starts with a letter (`v2.`).

### Consequences

* Good, because sharing needs no button, no account and no server.
* Good, because a link opens without the browser that made it, and also when that browser refuses to save.
* Bad, because the id of a food can never be removed. If the dataset drops one, the catalog must send it to its successor, or old links break.
* Bad, because the link has whole grams and no locks. The person's own pot therefore still comes from the draft, and the page has to know which addresses are its own.
* Bad, because the pot goes to the access log of CloudFront. It has only foods and grams.
* Bad, because every link has the same preview in a messenger: the pages are prerendered, and none knows the pot.
* Bad, because a tab open since before a new release refuses the links that only the new one writes, until it is reloaded.

### Confirmation

`foodCatalog.test.ts` writes and reads every id of the real dataset, and has a list of old links with the pot that each one opens. Lines are only added to that list.

## Pros and Cons of the Options

### Readable text in the query

* Good, because a pot of five foods takes about 45 characters, all of them safe in an address.
* Neutral, because each new kind of data needs its own place in the format.

### Compressed JSON in the query

* Good, because it could carry the exact grams and the locks, and new fields would be free.
* Bad, because it is longer for a normal pot, and nobody can read it to understand a problem.
* Bad, because the names of the fields and the compression become part of a format that lives forever.

### Readable text in the fragment, after `#`

* Good, because the browser never sends it, so it stays out of the log.
* Bad, because some messengers and redirects drop it, and the link then opens an empty builder without saying why.
* Bad, because no server could ever make a preview from it.

### A short link, with the pot on a server

* Good, because it is the shortest, and could have a preview of the lunchbox.
* Bad, because it needs a server, a database and rules about abuse and how long to keep each link, for a site that has none of them.

## More Information

Revisit when there is a server, which could give short links and previews. The links of today must still open.
