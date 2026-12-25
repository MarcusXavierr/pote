---
status: accepted
date: 2026-12-25
decision-makers: Marcus Xavier
---

# Check each lunchbox on its own, and refuse to save over a list that cannot be read

## Context and Problem Statement

The lunchboxes are the first saved data that is a list. [ADR-0008](0008-store-each-value-as-versioned-json-and-never-erase-what-cannot-be-read.md) treats each key as one value: when any part of it fails the schema, the whole value is unreadable, and the next save replaces it. That is acceptable for the goals or for the draft of a pot, which take a minute to redo. For the lunchboxes, one damaged item would hide all the others, and the next save would erase months of them. What happens when part of the list, or all of it, cannot be read?

## Decision Drivers

* The lunchboxes exist only in the person's browser, so what the site erases is lost.
* One damaged lunchbox must not hide the others.
* Two tabs can be open, on different releases, and both can save.

## Considered Options

* One list, with each item checked on its own, and no save over a list that cannot be read
* One list as a single value, as ADR-0008 does
* One key for each lunchbox
* Move a list that cannot be read to a second key, and start a new one

## Decision Outcome

Chosen option: "One list, with each item checked on its own, and no save over a list that cannot be read", because it never puts a saved lunchbox out of reach without telling the person, and it keeps a single value to read and migrate.

* All lunchboxes are in `pote:lunchboxes`, in the format of ADR-0008, newest first. The schema of the value is only "a list".
* Reading checks each item with the schema of a lunchbox. It gives the good ones and how many are damaged, and the page shows that number.
* Saving writes the other items back exactly as they were stored, damaged ones and unknown fields too.
* When the JSON is broken, the version is another one or the value is not a list, saving changes nothing and says so. The person keeps what was typed and is asked to reload.
* Reading and writing happen in one step, with nothing asynchronous in the middle, so two saves in a row keep both lunchboxes. Two tabs keep both too, because each save starts from the list of now, and not from the one that the page showed.

ADR-0008 still holds for single values, such as the goals and the draft.

### Consequences

* Good, because a mistake in one lunchbox costs only that one, and a later release can still read it.
* Good, because an old tab cannot erase a list that a newer release wrote.
* Good, because a field that a newer release added survives a save by an older one.
* Bad, because with broken JSON reloading does not help, and that browser cannot save any lunchbox until a release repairs the list. Reloading helps only when the tab is older than the data.
* Bad, because damaged items stay in the storage with no way to delete them on the screen.
* Bad, because each tab has its own copy of the storage, a few milliseconds old. In Chromium, two tabs that saved less than about 20 ms apart lost one lunchbox. A person cannot do that, and a [Web Lock](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API) made it rare but did not end it.
* Bad, because each save writes the whole list again. A lunchbox has about 500 bytes, so this matters only with thousands of them.

### Confirmation

The tests of `lunchboxStore.ts` compare the stored text letter by letter: with a damaged item among good ones, with an unknown field, and after a refused save.

## Pros and Cons of the Options

### One list, with each item checked on its own, and no save over a list that cannot be read

* Neutral, because the store has one more answer, "unreadable", that the screen must explain.

### One list as a single value, as ADR-0008 does

* Good, because it needs no new code: it is what the goals do.
* Bad, because one damaged item hides every lunchbox, and the next save erases them.

### One key for each lunchbox

* Good, because a damaged lunchbox cannot touch another, and each save writes only one.
* Bad, because the order needs an index, which is again a list that can be damaged, or a scan of every key of the site.
* Bad, because a change of format would have to migrate many values, and could stop halfway.

### Move a list that cannot be read to a second key, and start a new one

* Good, because the person can always save.
* Bad, because the old lunchboxes disappear from the screen, and nobody would know that they still exist.
* Bad, because an old tab that meets data from a newer release would move away a list that is perfectly good.

## More Information

Revisit if people report a list that cannot be read, or when the data moves to an API.
