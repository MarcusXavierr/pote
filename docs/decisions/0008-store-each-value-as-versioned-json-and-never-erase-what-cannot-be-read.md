---
status: accepted
date: 2026-12-24
decision-makers: Marcus Xavier
---

# Store each value as versioned JSON and never erase what cannot be read

## Context and Problem Statement

User data lives in Local Storage, behind ports ([ADR-0003](0003-keep-user-data-in-local-storage-behind-tanstack-query.md)). That record asks for a version number in each stored value, but does not say where the version goes or what happens when a value cannot be read. The goals are the first saved data, and the draft of the pot and the lunchboxes will follow. Once people have data in their browsers, the format is hard to change. How is each value written, and what does the site do with one it does not understand?

## Decision Drivers

* The data exists only in the person's browser, so what the site erases is lost.
* A release can change the shape of a value, and an old tab can meet data from a newer release.
* The next kinds of saved data should not each solve this again.

## Considered Options

* The version inside the value: `pote:goals` holds `{ "version": 1, "data": … }`
* The version in the key: `pote:goals:v1` holds the data
* Each adapter with its own format

## Decision Outcome

Chosen option: "The version inside the value", because each kind of data keeps one key forever, so there is always a single value to read, replace or migrate.

* Each kind of data has its own key, `pote:<name>`. The goals are in `pote:goals`.
* `src/adapters/savedValue.ts` is the only module that reads and writes this format. Each adapter gives it a key, a version and a Zod schema.
* A key that does not exist is a normal answer, "none". Broken JSON, another version or data that fails the schema is a read error.
* Reading never writes. What cannot be read stays stored until the person saves again, and the screen says that it could not read it.
* The version goes up only when old data would be read wrongly. A new member in a union does not need it, because the old data is still valid.

### Consequences

* Good, because a mistake in a release does not destroy data: a later release can still read it.
* Good, because a new kind of data needs only a key, a version and a schema.
* Bad, because a person whose data cannot be read starts from the defaults, and the next save replaces the old value for good.
* Bad, because going back to an older release makes newer data unreadable there, even when only a union gained a member.
* Bad, because the first change of version still has to add the migration step. Nothing does it today.

### Confirmation

The tests of each adapter check the stored text letter by letter, and check that a value that cannot be read is still identical after the read. A Playwright test does the same on the built site.

## Pros and Cons of the Options

### The version inside the value

* Good, because one key holds the current state, whatever its version.
* Neutral, because each value carries a few more characters.
* Bad, because the value must be parsed before its version is known.

### The version in the key

* Good, because an old release and a new one can each keep their own value, so going back loses nothing.
* Good, because the version is known before parsing.
* Bad, because old keys stay behind, and a read has to look for each earlier version.
* Bad, because two tabs on different releases would save to different places without noticing.

### Each adapter with its own format

* Good, because each value has the simplest format for it, with no shared module.
* Bad, because the rule of never erasing would have to be written and tested again in each adapter, and one that forgets it loses data.

## More Information

Revisit when a value needs its first migration, or when the data moves to an API.
