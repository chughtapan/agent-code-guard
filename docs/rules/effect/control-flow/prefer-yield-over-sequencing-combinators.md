# `agent-code-guard/prefer-yield-over-sequencing-combinators`

**What it flags:** A use of an `Effect` combinator whose only job is to run one effect after another: `Effect.flatMap`, `Effect.andThen`, `Effect.zipRight`, `Effect.zipLeft`, `Effect.tap`, `Effect.as`, and `Effect.asVoid`. Both forms are reported: the direct call `Effect.flatMap(first, next)` and the argument inside a pipe, `first.pipe(Effect.flatMap(next))` or `first.pipe(Effect.asVoid)`.

**Why:** A function that runs three steps in order should read as three lines. A chain of sequencing combinators states the same order through nested calls and callbacks, so the reader has to unfold it. Inside `Effect.gen` or `Effect.fn`, each step is one `yield*` statement, values have names, and an early return is a plain `if`.

The rule is enabled in the `strict` preset only.

## Before (flagged)

```ts
import { Console, Effect } from "effect";

function exitUnsuccessfully(line: string) {
  return Console.error(line).pipe(
    Effect.andThen(
      Effect.sync(() => {
        process.exitCode = 1;
      }),
    ),
  );
}
```

## After (preferred)

```ts
import { Console, Effect } from "effect";

const exitUnsuccessfully = Effect.fnUntraced(function* (line: string) {
  yield* Console.error(line);
  process.exitCode = 1;
});
```

Each combinator has a statement form:

| Combinator                      | Statements                                              |
| ------------------------------- | ------------------------------------------------------- |
| `Effect.flatMap(first, next)`   | `const value = yield* first; return yield* next(value);` |
| `Effect.andThen(first, second)` | `yield* first; return yield* second;`                   |
| `Effect.zipRight(first, second)` | `yield* first; return yield* second;`                  |
| `Effect.zipLeft(first, second)` | `const value = yield* first; yield* second; return value;` |
| `Effect.tap(first, observe)`    | `const value = yield* first; yield* observe(value); return value;` |
| `Effect.as(first, value)`       | `yield* first; return value;`                           |
| `Effect.asVoid(first)`          | `yield* first;`                                         |

## Detection

The rule follows the import, not the name. It reports a member of the `Effect` module reached through:

- `import { Effect } from "effect"`, including an alias such as `import { Effect as E } from "effect"`;
- `import * as Effect from "effect/Effect"`, under any local name;
- `import * as fx from "effect"`, as `fx.Effect.flatMap(...)`;
- `import { flatMap } from "effect/Effect"`, called as `flatMap(...)`.

A combinator that is passed without being called, such as `Effect.asVoid`, is reported when it is an argument of a `pipe` call.

The rule does **not** fire on:

- combinators that state a policy on one effect: `Effect.retry`, `Effect.timeout`, `Effect.catchTag`, `Effect.catchAll`, `Effect.orDie`, `Effect.withSpan`, `Effect.tapError`, `Effect.ensuring`, and the like;
- `Effect.map` and `Effect.mapError`, which change a value and run no second effect;
- the same names on other modules, such as `Option.flatMap`, `Stream.tap`, or `Layer.flatMap`;
- an object named `Effect` that is not imported from the `effect` package, or a file that uses `Effect` with no import;
- an `Effect` binding reached through a local alias such as `const E = Effect`.

Test files are checked like any other file. A test that chains effects has the same steps to read as the source it tests. A project that wants tests left alone turns the rule off for its test globs in its ESLint config.

## Exceptions

```ts
// eslint-disable-next-line agent-code-guard/prefer-yield-over-sequencing-combinators -- a point-free step in a combinator library that has no generator to move into
export const thenLog = Effect.tap(Effect.log);
```
