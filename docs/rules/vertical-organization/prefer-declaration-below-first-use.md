# `agent-code-guard/prefer-declaration-below-first-use`

This non-fixing rule keeps a file reading top-down. An internal constant,
schema, class or type sits below the first declaration that uses it, not at the
top of the file. A declaration that module evaluation order needs above its
user stays where it is and is never reported.

## The graph

Every top-level statement after the imports is one declaration, unwrapped from
`export`. Overload signatures belong to their implementation, and each
declarator of a `const a = 1, b = 2` statement is its own declaration.

- A **function** is a `function` declaration, a `const` bound to an arrow or a
  function expression, or a `const` bound to a function wrapper call:
  `Effect.fn(body)`, `Effect.fn("name")(body)` or `Effect.fnUntraced(body)`.
  `as`, `satisfies` and `!` around the initializer are ignored.
- A **type** is a `type`, an `interface`, or any `declare` form.
- A **value** is everything else: other `const`/`let`/`var` declarations,
  classes, enums, namespaces, `export default <expression>` and expression
  statements.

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

When the rule cannot tell, the reference is `load`. An immediately invoked
function, an object-literal method, and a callback passed to an unknown call
such as `rows.map((row) => schemaFor(row))` or `Schema.suspend(() => Other)`
are all `load`. A `load` reference only ever keeps a declaration where it is,
so this direction produces no false reports.

## Load needs

What a declaration needs initialized above it is its `load` references plus
everything that can be called through them. Naming a function may call it, so
everything its body names is followed, through further functions. `const table
= build()` runs `build`, so what `build` reads must be above `table` even
though `build` itself is hoisted. Naming a value may call the code it keeps:
`const limits = new Limits()` or `Limits.make()` runs members of `Limits`, and
`handlers.limit()` runs a plain function that `Effect.fn` wrapped inside
`handlers`, so the `deferred` references of a class or of any other value are
followed too.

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

A declaration `D` is reported when all of these hold:

1. `D` is a value or a type, and it is not exported: not directly, not by an
   `export { }` specifier, not as the default. Functions are ordered by
   [`prefer-stepdown-function-order`](prefer-stepdown-function-order.md).
2. `D` has a first user `U` and sits above it. For a value, `U` is the first
   declaration in file order that references it as a value, or as a type when
   no value reference exists. For a type, `U` is the first declaration that
   references it at all. `U` declares a name, and `U` and `D` do not reference
   each other in a cycle.
3. No declaration at or above `U`, including `U` itself, has `D` in its load
   needs.
4. No statement that declares nothing, such as `registry.set("a", 1)`, sits
   between `D` and `U`, unless `D` is a variable without an initializer or one
   built only from literals. Such a statement runs for its effect, and moving
   an evaluated declaration across it changes which of the two runs first.
5. `D` is not a type that shares its name with a value declared above `U`, as
   in `const Row = Schema.Struct(...)` beside `type Row = typeof Row.Type`.
   That type is read with its value and sits where the value does.

Condition 3 means a position below `U` exists where the module still loads.
Fix reports one at a time: a move can change the first user of another
declaration.

The rule follows names, not effects. Two initializers that change the same
object, such as `const first = counter.next()` above `const second =
counter.next()`, keep their results only in the order they are written, and
the rule does not see that. Keep such declarations where they are with a
disable comment that says why.

The rule does not report an unreferenced declaration, a declaration that is
below its first user but not next to it, or a declaration whose first user is a
statement with no name. It does not report the members of a load chain that
must stay above their user; it reports only the last member when its own first
user reads it lazily. After moving that member, move what it is built from to
sit directly above it, in dependency order.

## Options

```ts
{
  functionWrappers?: string[];   // default ["Effect.fn", "Effect.fnUntraced"]
  deferredCallbacks?: string[];  // default ["Effect.fn", "Effect.fnUntraced", "Effect.gen"]
  lazyBodies?: boolean;          // default true
  exported?: "exempt" | "check"; // default "exempt"
}
```

- `functionWrappers` lists the dotted names of calls whose first argument is
  the function a `const` is bound to. `W(body)` and `W(...)(body)` both match.
  The list replaces the default.
- `deferredCallbacks` lists the dotted names of calls that keep a function
  argument for later. Add `Effect.suspend`, `Effect.sync` or `Schema.suspend`
  when a repository only runs them after load. The list replaces the default.
- `lazyBodies: false` follows generator bodies passed to a function wrapper
  like any other function body. It reports less and assumes nothing about
  Effect.
- `exported: "check"` applies the rule to exported declarations too.

Names are matched as written, so an aliased import such as `E.fn` needs its own
entry.

## Valid

```ts
export function isPerson(input: unknown) {
  return Schema.is(Person)(input);
}

const Address = Schema.Struct({ city: Schema.String }); // Person evaluates it at load
const Person = Schema.Struct({ name: Schema.String, address: Address });
```

```ts
const loadSettings = Effect.fn("loadSettings")(function* () {
  return yield* readDirectory(); // runs when the layer is built, not at load
});

class Settings extends Context.Tag("Settings")<Settings, string>() {}

export const settingsLayer = Layer.effect(Settings, loadSettings()); // needs both above

function readDirectory() {
  return Effect.succeed(DIRECTORY);
}

const DIRECTORY = "/etc/settings";
```

```ts
export function lookup(key: string) {
  return table.has(key);
}

const ROWS = ["a", "b"]; // build() reads it while table is initialized
const table = build();

function build() {
  return new Set(ROWS);
}
```

```ts
export const MAXIMUM_WAIT_SECONDS = 30; // exported

export function wait(seconds: number) {
  return Math.min(seconds, MAXIMUM_WAIT_SECONDS);
}
```

## Flagged

```ts
const LIMIT = 3; // move below limit

export function limit() {
  return LIMIT;
}
```

```ts
interface Sender { readonly name: string } // move below Message

export function send(message: Message) {
  return message.sender.name;
}

interface Message { readonly sender: Sender }
```

```ts
const RETRIES = 3; // move below fetchUser: the generator body runs later

export const fetchUser = Effect.fn("fetchUser")(function* (id: string) {
  return yield* request(id, RETRIES);
});
```

```ts
const BASE = 10; // move below base: doubled is below base too

export function base() {
  return BASE;
}

export const doubled = BASE * 2;
```
