---
status: accepted
date: 2026-12-24
decision-makers: Marcus Xavier
---

# Rank names above aliases and show the matched alias

## Context and Problem Statement

The same food has different names across Brazil: mandioca is also aipim and macaxeira. The dataset brings those names in an `aliases` column, separate from the food's name. Someone who searches for "macaxeira" must find "Mandioca cozida", but a list of results without the word they typed looks like a mistake. How does the search use aliases, and what does the user see?

## Decision Drivers

* People must find a food by the name they use at home.
* A result must explain itself, without the user knowing that aliases exist.
* A food must have the same name in the search, in the pot and in a saved lunchbox.

## Considered Options

* Search aliases, rank names first, and show the alias that matched
* Join the name and the aliases into one search text
* Show the food under the name the user typed

## Decision Outcome

Chosen option: "Search aliases, rank names first, and show the alias that matched", because it finds the food by any of its names and still makes clear why it is there.

* Each word of the search may match the name or an alias, so "macaxeira cozida" finds "Mandioca cozida".
* Between matches of the same quality, foods whose name matches every word come before foods that needed an alias. [ADR-0005](0005-rank-whole-words-above-parts-of-words.md) defines the quality of a match.
* When an alias was needed, the result shows it next to the name: "Mandioca cozida · macaxeira". When the name is enough, no alias appears.

### Consequences

* Good, because regional names work without a region setting.
* Good, because a badly chosen alias in the dataset is visible in the results, so it gets noticed and fixed.
* Bad, because the search must report which alias matched, not only which food. A plain filter over one text is not enough.
* Bad, because this order is not enough on its own: "ata" is an alias of pinha, and is also inside the name "batata". It depends on ADR-0005 to put pinha first.
* Bad, because the result row needs room for a second text on small screens.

### Confirmation

Unit tests of the search cover three cases: a word found only in an alias returns the food and that alias, a food matched by name comes before an equally good match by alias, and a food matched by name returns no alias.

## Pros and Cons of the Options

### Search aliases, rank names first, and show the alias that matched

* Neutral, because it works with a linear scan or with a search library, but with a library a higher weight for the name does not guarantee the order by itself.

### Join the name and the aliases into one search text

* Good, because it is the simplest code: one string per food and one `includes` per word.
* Bad, because the app cannot tell why a food matched, so it can neither explain the result nor put names first.

### Show the food under the name the user typed

* Good, because the user reads their own word: "Macaxeira cozida".
* Bad, because aliases are loose words, not full names, so the app would have to build a name for each one.
* Bad, because the same food would have one name in the search and another in the saved lunchbox.

## More Information

The dataset and its `aliases` column are described in `docs/dataset.md`, in the `pote-data-pipeline` repository.
