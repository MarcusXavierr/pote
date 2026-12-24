---
status: accepted
date: 2026-12-24
decision-makers: Marcus Xavier
---

# Rank whole words above parts of words

## Context and Problem Statement

The search runs on every key, so it has to accept unfinished words: "fran" must already show frango. Accepting any part of a word also brings in unrelated foods. In the TACO names, "sal" is inside "salsa", "salada" and "salgado", and "ata", a regional name for pinha, is inside every "batata". In which order do the results appear?

## Decision Drivers

* Short names such as sal, ovo, chá and ata must be findable.
* Results must appear while the user is still typing.
* The order must be easy to explain and to test.

## Considered Options

* Whole word, then start of a word, then middle of a word
* Any part of a word, with no preference
* Whole words and starts of words only
* The relevance score of a search library

## Decision Outcome

Chosen option: "Whole word, then start of a word, then middle of a word", because it puts the exact food first without hiding anything.

Results are sorted by these rules, in this order:

1. Quality of the match: whole word, then start of a word, then middle of a word. With several words in the search, the weakest one counts.
2. Name before alias, as in [ADR-0004](0004-rank-names-above-aliases-and-show-the-matched-alias.md).
3. Position: the earlier the word appears, the better. "Sal, grosso" comes before "Manteiga, com sal".

Case, accents and punctuation are ignored, both in the search and in the names. "peito de frango grelhado" and "peito de frango, grelhado" are the same search. Spaces and punctuation separate words, so "couve-flor" is two words.

### Consequences

* Good, because "ata" shows pinha before the potatoes, even though "ata" is only an alias.
* Good, because "leite" shows milk before "Creme de leite".
* Bad, because the order can change while the user types. Someone on the way to "salmão" sees salt first at "sal".
* Bad, because gender counts as a different word: "frango cru" puts "Coração de frango, cru" above "Asa de frango com pele, crua".
* Bad, because the third rule depends on how the names are written. The dataset uses the names people say, so "frango" is the third word of both "Peito de frango" and "Coxinha de frango", and position cannot put the meat before the snack.

### Confirmation

Unit tests of the search check the first result for "sal", "ata" and "leite", that "fran" already finds frango, and that a search with and without commas returns the same list.

## Pros and Cons of the Options

### Whole word, then start of a word, then middle of a word

* Good, because it needs no library: three comparisons per word.
* Neutral, because it does not handle typos. If fuzzy search is added, its results go after these.

### Any part of a word, with no preference

* Good, because it is one `includes` per word.
* Bad, because in the TACO names "sal" returns 30 foods, and salt is not among the first ones.

### Whole words and starts of words only

* Good, because "ata" would stop finding potatoes at all.
* Bad, because someone who types the middle of a word gets an empty list instead of a worse result.

### The relevance score of a search library

* Good, because it also weighs rare words and handles typos.
* Bad, because the order comes from a formula, so it is hard to explain why one food came first, and it can change with the dataset.

## More Information

The rules were tried on the 597 names of the TACO table. Whole word alone was not enough: "sal" is also a whole word in "Manteiga, com sal", which is why position is the third rule.
