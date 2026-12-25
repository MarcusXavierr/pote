---
status: accepted
date: 2026-12-24
decision-makers: Marcus Xavier
---

# Order equal matches by common foods, then by how they are written

## Context and Problem Statement

[ADR-0004](0004-rank-names-above-aliases-and-show-the-matched-alias.md) and [ADR-0005](0005-rank-whole-words-above-parts-of-words.md) order the results by the quality of the match, name before alias, and position. Many foods are still equal after that: "feijão" is the first whole word of more than twenty names. The first result starts open, so its choice shows in every search, and in the order of the file "macarrão" opens "Macarrão instantâneo, cru" and "ovo" opens "Ovo de codorna, cru". Which food comes first when several match equally well?

## Decision Drivers

* The first result should be what people most often put in a lunchbox.
* The order must be easy to explain and to test.
* The dataset is generated in another repository, and is never edited here.

## Considered Options

* A short list of common foods, then two rules about how the food is written
* Only the two rules
* All raw foods last
* The order of the file

## Decision Outcome

Chosen option: "A short list of common foods, then two rules about how the food is written", because no rule about names knows that carioca beans are more common than "Feijão tropeiro", and a list alone says nothing about the other 760 foods.

After the three rules of ADR-0005, equal matches are sorted by these, in this order:

1. The foods in `src/core/domain/commonFoods.ts` come first, in the order of that list. It has about 40 foods, by id.
2. A raw food goes after the others when the dataset also has its cooked version. Bananas have none, so a raw banana still comes first.
3. The name with fewer words before the first comma comes first: "Ovo cozido" before "Ovo de codorna, cru". It counts words and not letters, because one letter more or less says nothing about a food.

What is still equal keeps the order of the file.

Foods with 0 kcal do not appear in the search at all. Today they are the two salts, which Pote does not track. So the check of "sal" in ADR-0005, and its examples with salt, no longer apply. The rest of that record stays.

### Consequences

* Good, because "feijão", "arroz", "leite" and "frango grelhado" open "Feijão carioca, cozido", "Arroz branco, cozido", "Leite integral" and "Peito de frango sem pele, grelhado".
* Good, because changing what comes first is a one-line change in a list that anyone can read.
* Good, because the ids are the same in both languages, so the list also works in English.
* Bad, because the list is an opinion, and someone has to maintain it.
* Bad, because the list never beats a better match. "Carne moída" opens "Carne de porco moída, cozida", whose name has both words, and the ground beef, found by an alias, comes later. In English, "rice" opens "Rice noodles, cooked".
* Bad, because a food on the list also comes first in searches where it is not the obvious one, so a food should be there only when it has to win a tie.
* Bad, because a food removed from the dataset would leave an id with no food in the list. A test catches it.

### Confirmation

Unit tests of the search check each rule with a few small foods, and that a common food never comes before a better match. Tests with the real dataset check the first result of the searches above, and that every id of the list exists.

## Pros and Cons of the Options

### A short list of common foods, then two rules about how the food is written

* Neutral, because the list needs only the foods that lose a tie they should win, and the rules handle the rest.

### Only the two rules

* Good, because there is nothing to maintain.
* Bad, because "leite" opens "Leite condensado", "feijão" opens "Feijão tropeiro" and "frango grelhado" opens "Coração de frango, grelhado".

### All raw foods last

* Good, because it is one simple rule.
* Bad, because fruit and salad are eaten raw: "banana" would open "Banana-da-terra, assada", and "tomate" a canned tomato.

### The order of the file

* Good, because it needs no code.
* Bad, because the file follows its sources, so raw, instant and quail come before what people eat.
