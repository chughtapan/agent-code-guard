# `agent-code-guard/require-stable-file-shell`

Requires a non-fixing, stable TypeScript file shell. Each file has exactly one JSDoc overview with exactly one non-empty `@file` tag.

Before that overview, only a byte-zero hashbang and SPDX/copyright comments are allowed. Between it and the import shell, triple-slash directives and directive-prologue string literals are allowed. Imports then form one contiguous shell.

Every bare side-effect import has a paired, immediately adjacent line-comment barrier with the same non-empty reason:

```ts
// agent-code-guard: side-effect-import-begin -- evaluation-order: registration initializes the runtime
import "./registration";
// agent-code-guard: side-effect-import-end -- evaluation-order: registration initializes the runtime
```

The comments state an evaluation-order constraint and make the import an explicit hard partition for the reviewed sorting workflow. They are not generic section comments. The rule neither fixes code nor provides suggestions.

## Options

```ts
{
  entryLink?: "off" | "exported"; // default "off"
}
```

- `entryLink: "off"` leaves the content of the overview alone. A file whose entry point comes first needs no pointer to it.
- `entryLink: "exported"` also requires the overview to say where to start reading. It contains at least one inline `{@link Name}`, `{@linkcode Name}` or `{@linkplain Name}` whose `Name` is a top-level declaration the file exports: directly, by an `export { }` specifier, or as the default. `{@link Service.run}` names `Service`. The link sits anywhere in the overview block; a link in another comment does not count.

```ts
/**
 * @file Opens and closes conversations between two agents.
 * Start at {@link openConversations}.
 */
```

A file that exports no named declaration of its own has no entry point to name and is exempt: a script, a test, a barrel of re-exports, or a file whose only export is an anonymous default. The check confirms that a link names an exported declaration, not that it names the right one.

## Flagged under `entryLink: "exported"`

```ts
/** @file Opens and closes conversations between two agents. */
export function openConversations() {} // the overview links no exported declaration
```

```ts
/** @file Opens conversations. See {@link decide}. */
export function openConversations() {
  return decide();
}

function decide() {} // linked, but not exported
```
