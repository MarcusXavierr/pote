# Architecture Decision Records

Each file records one architecturally significant decision, in [MADR](https://adr.github.io/madr/) format.

An accepted ADR is immutable. When a decision changes, do not edit the old record: write a new ADR and set the old one's `status` to `superseded by ADR-NNNN`.

| ADR | Decision | Status |
| --- | --- | --- |
| [0001](0001-prerender-the-site-with-tanstack-start.md) | Prerender the site with TanStack Start | accepted |
| [0002](0002-separate-the-core-with-ports-and-adapters.md) | Separate the core with ports and adapters | accepted |
| [0003](0003-keep-user-data-in-local-storage-behind-tanstack-query.md) | Keep user data in Local Storage behind TanStack Query | accepted |
| [0004](0004-rank-names-above-aliases-and-show-the-matched-alias.md) | Rank names above aliases and show the matched alias | accepted |
| [0005](0005-rank-whole-words-above-parts-of-words.md) | Rank whole words above parts of words | accepted |
| [0006](0006-translate-the-interface-with-paraglide.md) | Translate the interface with Paraglide | accepted |
| [0007](0007-give-each-language-its-own-urls.md) | Give each language its own URLs | accepted |
| [0008](0008-store-each-value-as-versioned-json-and-never-erase-what-cannot-be-read.md) | Store each value as versioned JSON and never erase what cannot be read | accepted |
| [0009](0009-order-equal-matches-by-common-foods-then-by-how-they-are-written.md) | Order equal matches by common foods, then by how they are written | accepted |
| [0010](0010-check-each-lunchbox-on-its-own-and-refuse-to-save-over-an-unreadable-list.md) | Check each lunchbox on its own, and refuse to save over a list that cannot be read | accepted |
| [0011](0011-keep-the-pot-in-the-query-as-readable-text.md) | Keep the pot in the query, as readable text | accepted |

## Adding one

Use the `writing-madrs` skill, number the record next in sequence, and add its row above in the same commit.
