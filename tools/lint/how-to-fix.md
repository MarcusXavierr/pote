How to fix these findings

- Fix the cause, not the number. Don't raise a limit, turn a rule off or add an ignore comment unless the user agrees.
- Too complex, too deep or a nested ternary: say in one sentence what the function does, then rewrite it to read like that sentence. Return early or use a lookup table. Moving the same branches into helpers that are called once is not a fix.
- Too many parameters: group the values that travel together and give the group a name from the domain.
- Duplicated code: name the idea both copies share. If they only look alike, leave them and ask.
- Unsafe cast, `any` or `!`: check the value where it enters the app, so its type is true everywhere else.
- Empty block or floating promise: decide what happens when it fails. A comment or `void` only hides it.
- Props passed through several components: render the child where the data is, or pass it as `children`.
- Unused file, export or dependency: delete it, or finish wiring it in.
