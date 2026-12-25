# `agent-code-guard/prefer-values-above-functions`

This non-fixing rule keeps a file's values at the top. Every top-level
constant, schema, configuration object, decoder and `enum`, exported or not,
sits after the imports and above the first function, so no function reads a
value that is defined below it. A value that module evaluation order needs
below a `const` function or a class stays where it is and is never reported.

Together with its two neighbours the rule gives a file one shape:

1. imports;
2. values, in dependency order;
3. functions, top-down from the entry point
   ([`prefer-stepdown-function-order`](prefer-stepdown-function-order.md));
4. each internal type below the first declaration that uses it
   ([`prefer-type-below-first-use`](prefer-type-below-first-use.md)).

Classes are placed by no rule. An error class or a `Context.Tag` class sits
where its author puts it, and counts only for evaluation order.

## The graph

Every top-level statement after the imports is one declaration, unwrapped from
`export`. Overload signatures belong to their implementation, and each
declarator of a `const a = 1, b = 2` statement is its own declaration.

- A **function** is a `function` declaration, a `const` bound to an arrow or a
  function expression, or a `const` bound to a function wrapper call:
  `Effect.fn(body)`, `Effect.fn("name")(body)` or `Effect.fnUntraced(body)`.
  `as`, `satisfies` and `!` around the initializer are ignored.
- A `const` bound to a **program** is a function too. A program is a call to a
  program constructor that is handed a function or the result of another
  call, with or without a `.pipe(...)` after it: `Effect.gen(function* ()
  {})`, `Effect.sync(() => ...)`, `Effect.async(...)`, `Effect.suspend(...)`,
  `Effect.promise(...)`, `Effect.tryPromise(...)`, and a layer built from one,
  such as `Layer.effect(Tag, loadSettings())`, `Layer.scoped(Tag, acquire())`,
  `Layer.unwrapEffect(Effect.gen(...))` or
  `Layer.effectDiscard(Effect.sync(...))`. Such a constant holds code that
  runs later, not data, so it is ordered with the functions that read it.
- A **value** is any other `const`, `let` or `var` declarator, and every
  `enum`. That includes a destructuring declaration, a `let` bound to a
  function or a program, a wrapper call without a function, an ambient
  `declare const`, and data that only contains functions: an `as const`
  object that holds arrow functions, a table of handlers, a schema with a
  filter callback, or `Effect.succeed(1)`.
- A **class** is a `class` declaration or a `const` bound to a class
  expression. A class and a `namespace` are initialized where they are written
  and are not placed by this rule.
- Everything else is not a value either: a `type`, an `interface`, any other
  `declare` form, `export default <expression>`, and a statement that declares
  nothing, such as `main()` or `registry.set("a", 1)`.

A reference from one declaration to another is one of four kinds:

- **type**: a type reference, or a value named under `typeof` in a type. It is
  erased and has no evaluation order.
- **lazy**: a value reference that runs only when an effect is run. The lazy
  boundaries are a generator passed directly to a deferred-callback call
  (`Effect.gen`, `Effect.fn`, `Effect.fnUntraced`), whether or not a `const` is
  bound to it, and any function passed directly to a configured
  deferred-callback call that is not a function wrapper.
- **deferred**: a value reference that runs when something is called or a class
  is used. The deferring boundaries are the body of a function declaration,
  the function a `const` is bound to, a plain function passed directly to a
  function wrapper, class method, accessor and constructor bodies, and
  instance field initializers. A class that runs code while it is defined
  (a decorator, a `static {}` block, or a `static` initializer that is not a
  literal) may call its own members there, so its members are `load`.
- **load**: every other value reference. It is evaluated when the module loads.
  That covers initializers at any call depth (`Schema.Struct({ a: Other })`,
  `Schema.decodeUnknown(schema)`, `Layer.effect(Tag, load())`), class
  `extends` expressions, decorators, computed keys, `static` initializers and
  `static {}` blocks, enum initializers, and the wrapper part of a function:
  the callee and every argument of `Effect.fn("name", options)(body, ...)`
  other than the body. A value named in a type outside `typeof`, such as a
  computed key of an interface, also counts as `load`, as it does for
  `@typescript-eslint/no-use-before-define`.

When the graph cannot tell, the reference is `load`. An immediately invoked
function, an object-literal method, and a callback passed to an unknown call
such as `rows.map((row) => schemaFor(row))` or `Schema.suspend(() => Other)`
are all `load`. A `load` reference only ever holds a value where it is, so this
direction produces no false reports.

## Load needs

What a declaration needs initialized above it is its `load` references plus
everything that can be called through them. Naming a function may call it, so
everything its body names is followed, through further functions. `const table
= build()` runs `build`, so what `build` reads must be above `table` even
though `build` itself is hoisted. Naming a value may call the code it keeps:
`const limits = new Limits()` or `Limits.make()` runs members of `Limits`, and
`handlers.limit()` runs a plain function that `Effect.fn` wrapped inside
`handlers`, so the `deferred` references of a class or of any other value are
followed too. The needs of a need count as well: a value built from a value
that needs a class needs that class.

One exception follows Effect's semantics. Calling a function made by
`Effect.fn` or `Effect.fnUntraced` from a generator returns an effect before
the generator body runs, so the body is not followed. `Layer.effect(Settings,
loadSettings())` therefore needs `loadSettings` above it, but not what the body
of `loadSettings` names. A plain function passed to the wrapper runs when the
result is called, so it is followed.

A statement that names a `run` function (`Effect.runSync`,
`Effect.runPromise`, `Effect.runFork`, `NodeRuntime.runMain`, any identifier
`run` or `runX`) may execute lazy code while the module loads. Its deferred
callbacks count as `load`, and it needs everything it reaches, lazy bodies
included. The same holds for a declaration that can call such a statement at
load, as in `const settings = execute(load())` beside
`function execute(effect) { return Effect.runSync(effect); }`. A runner
imported under another name is not recognized.

## What is reported

A value `V` is reported when all of these hold:

1. A declaration `A` above `V` has to sit below it. `A` is the first function
   above `V`, in any form, whether or not it reads `V`. Before that function,
   `A` is the first class or namespace that reads `V` or reads a value built
   from `V`: a class sits where its author puts it, so only a class that reads
   the value has to follow it.
2. The load needs of `V` contain no `const` function, no class and no
   namespace. Such a value has to follow what it needs, and is accepted
   anywhere after it. `export const settingsLayer = Layer.effect(Settings,
   loadSettings())` follows the `Settings` class and the `loadSettings`
   constant; `const HANDLERS = { open, close }` follows the `const` functions
   it lists. A `function` declaration is hoisted and holds nothing: `const
   table = build()` can sit above `function build()`.
3. No statement that declares nothing, such as `registry.set("a", 1)` or
   `export default defineConfig(...)`, sits between `A` and `V`, unless `V` is
   a variable without an initializer, an enum of literals, or a value built
   only from literals. Such a statement runs for its effect, and moving an
   evaluated value across it changes which of the two runs first.

Condition 2 means a position above `A` exists where the module still loads:
every other value `V` needs is reported too, or is already above `A`. Move the
reported values of one file together and keep their order.

The message names the value and `A`. For a function, `A` is the first function
of the file, which is where the values end.

The rule follows names, not effects. Two initializers that change the same
object, such as `const first = counter.next()` above `const second =
counter.next()`, keep their results only in the order they are written, and
the rule does not see that. Keep such declarations where they are with a
disable comment that says why.

## Reading a value before its definition

`@typescript-eslint/no-use-before-define` is configured with `variables:
false` and `classes: false` in the presets, because it cannot tell a `const`
function from a `const` value: with `variables: true` it reports every caller
that sits above its `const` callee, which is the order
`prefer-stepdown-function-order` asks for. With `variables: false` it still
reports a read in the scope of the declaration itself, such as `const double =
LIMIT * 2` above `const LIMIT = 3`, and `enums: true` reports an enum read
above its declaration from anywhere.

This rule is therefore what forbids a top-level value below a function, or
below a class, that reads it. Two reads before the definition remain accepted,
because evaluation order leaves no other place:

- a function above a value that is held below a `const` function or a class,
  such as a function that returns `settingsLayer`;
- a function or a class above a class it uses, since classes are placed by no
  rule.

## Options

```ts
{
  functionWrappers?: string[];    // default ["Effect.fn", "Effect.fnUntraced"]
  deferredCallbacks?: string[];   // default ["Effect.fn", "Effect.fnUntraced", "Effect.gen"]
  programConstructors?: string[]; // default below
  lazyBodies?: boolean;           // default true
}
```

- `functionWrappers` lists the dotted names of calls whose first argument is
  the function a `const` is bound to. `W(body)` and `W(...)(body)` both match.
  A `const` bound to such a call is a function, not a value. The list replaces
  the default.
- `deferredCallbacks` lists the dotted names of calls that keep a function
  argument for later. Add `Effect.suspend`, `Effect.sync` or `Schema.suspend`
  when a repository only runs them after load. The list replaces the default.
- `programConstructors` lists the dotted names of calls that build a program.
  A `const` bound to such a call, when the call is handed a function or the
  result of another call, is a function, not a value. The default is
  `Effect.gen`, `Effect.sync`, `Effect.async`, `Effect.suspend`,
  `Effect.promise`, `Effect.tryPromise`, `Layer.effect`,
  `Layer.effectDiscard`, `Layer.scoped`, `Layer.scopedDiscard`,
  `Layer.unwrapEffect` and `Layer.unwrapScoped`. The list replaces the
  default. It decides only what is a function: when the callback of such a
  call runs is still decided by `deferredCallbacks`.
- `lazyBodies: false` follows generator bodies passed to a function wrapper
  like any other function body. It reports less and assumes nothing about
  Effect.

Names are matched as written, so an aliased import such as `E.fn` needs its own
entry. Give
[`prefer-stepdown-function-order`](prefer-stepdown-function-order.md) the same
values.

## Valid

```ts
import { Schema } from "effect";

const DEFAULT_PORT = 80;
export const Settings = Schema.Struct({ port: Schema.Number });
const decodeSettings = Schema.decodeUnknown(Settings);

export function readSettings(input: unknown) {
  return withDefaults(decodeSettings(input));
}

function withDefaults(settings: unknown) {
  return { port: DEFAULT_PORT, settings };
}
```

```ts
const loadSettings = Effect.fn("loadSettings")(function* () {
  return yield* readDirectory();
});

class Settings extends Context.Tag("Settings")<Settings, string>() {}

export const settingsLayer = Layer.effect(Settings, loadSettings()); // needs both above

function readDirectory() {
  return Effect.succeed("/etc/settings");
}
```

```ts
export function dispatch(kind: Kind) {
  return HANDLERS[kind]();
}

const open = () => "open";
const close = () => "close";

const HANDLERS = { open, close }; // needs the const functions above
```

```ts
const serve = Effect.fn("serve")(function* () {
  return yield* Layer.launch(spanExport);
});

const spanExport = Layer.unwrapEffect( // a program, ordered like a function
  Effect.gen(function* () {
    return Layer.empty;
  }),
);
```

```ts
export class SettingsError extends Error {} // a class may sit above the values

const LIMIT = 3;

export function limit() {
  return LIMIT;
}
```

```ts
function main() {
  return 1;
}

main(); // a statement, not a value

export default main;
```

## Flagged

```ts
export function limit() {
  return LIMIT;
}

const LIMIT = 3; // move above limit
```

```ts
export function lookup(key: string) {
  return table.has(key);
}

function build() {
  return new Set(["a", "b"]);
}

const table = build(); // move above lookup: build is hoisted
```

```ts
export const fetchUser = Effect.fn("fetchUser")(function* (id: string) {
  return yield* request(id, RETRIES);
});

const RETRIES = 3; // move above fetchUser

enum Mode { Strict, Loose } // move above fetchUser
```

```ts
export class Limits {
  current() {
    return LIMIT;
  }
}

const LIMIT = 3; // move above Limits, which reads it
```
