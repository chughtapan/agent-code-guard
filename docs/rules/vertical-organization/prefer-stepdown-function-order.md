# `agent-code-guard/prefer-stepdown-function-order`

This non-fixing rule keeps a file's function narrative in caller-before-callee
order without pretending that rearranging declarations is automatically safe.

A top-level function is a `function` declaration or a `const` bound to a
function: an arrow, a function expression, or a function wrapper call such as
`Effect.fn(body)`, `Effect.fn("name")(body)` or `Effect.fnUntraced(body)`.
`as`, `satisfies` and `!` around the initializer are ignored. A `let` or `var`
binding, a destructured binding, and a `const` bound to any other call are
values, which
[`prefer-declaration-below-first-use`](prefer-declaration-below-first-use.md)
orders.

It first reports independent story-band violations:

- Top-level exported functions precede unexported functions. A declaration is
  exported when it is directly exported, default exported, or named by a
  top-level local export specifier. Re-exports do not affect a local function.
- In each class body, constructors precede public/default-public/protected
  methods, which precede TypeScript `private` and ECMAScript `#private`
  methods.

An exported function may follow unexported functions when a function earlier in
the file uses it: it is then a step below its caller, and it can sit beside the
functions it calls. The caller can be any function, including a function passed
to an unknown wrapper. A use at module level, a recursive call, a use
from a function that the exported function itself calls back, and a use that
appears after the declaration do not count, so an exported function that no
earlier function uses still leads the file. Class methods have no such
allowance.

The rule then orders callers above the functions they use within the same
band. A top-level function uses another when an unshadowed identifier anywhere
in its declaration resolves to that one top-level function: a call, or the
name passed on as a value, as in `Effect.catchTag("Changed", unavailable)` or
`rows.map(format)`. A use inside a nested arrow, a callback or an
`Effect.gen` body belongs to the top-level function around it. A class edge
requires `this.method()` or `this.#method()`, directly in a method body, to
name one own eligible method with matching staticness. The class form is a
navigation heuristic, not a claim about runtime dispatch.

Uses through aliases, imports, globals, computed members, `super`, optional
calls, `typeof` in a type, inherited/class-qualified calls, and cross-file
targets are ignored. Decorated methods, accessors, fields, static blocks,
abstract/signature-only methods, and overload signatures are not ordered.
Overload implementations remain eligible; their signatures attach to that
implementation rather than becoming graph vertices.

The graph deduplicates repeated uses, retains the earliest one for a
diagnostic, collapses cycles, and ignores intra-cycle edges. An edge is ordered
only when the caller component's last declaration occurs before the callee
component's first declaration.

A callee with a single caller has one place to sit, below that caller. A helper
that two or more functions use has no such place, so the rule accepts it
anywhere: above its callers, between them, or below them. The callers of a
top-level function are the functions that use it: top-level functions in any
band, class methods, and any other function, such as one passed to an unknown
wrapper. A function nested inside a top-level function belongs to that
function. The callers of a method are the eligible methods of its class, in any
band. A use at module level, members of the helper's own cycle, and the helper
using itself do not count.

A caller inside a declaration cycle can already precede its callee while its
cycle still does not, because the constraint applies to the whole component. The
diagnostic names the cycle member that follows the callee, so the report states
the constraint that is actually violated rather than one that already holds.
Satisfy it by moving the callee below the entire cycle, or by breaking the
cycle.

## Module evaluation order

A `function` declaration is hoisted, so it can always move. A `const` function
cannot move below a statement that evaluates it while the module loads. The
rule reads those constraints from the same declaration graph as
[`prefer-declaration-below-first-use`](prefer-declaration-below-first-use.md),
and never reports an order that evaluation order forces:

- A callee above its caller is not reported when a declaration at or above the
  caller, or above the last member of the caller's cycle, evaluates the callee
  at load. `const DEFAULT_LABEL = format(" none ")` keeps the `const` function
  `format` above a later `label` that also calls it, and
  `Effect.fn("run")(body, Effect.catchAll(recover))` keeps `recover` above
  `run`.
- An internal `const` function that an exported declaration below it evaluates
  at load does not start the internal band. `Layer.effect(Settings,
  loadSettings())` needs `loadSettings` above the exported layer, so exported
  functions may follow both. The function keeps its internal band for call
  order.

A hoisted `function` declaration gets neither allowance, and neither does a
function that sits below the export that names it.

## Options

```ts
{
  functionWrappers?: string[];   // default ["Effect.fn", "Effect.fnUntraced"]
  deferredCallbacks?: string[];  // default ["Effect.fn", "Effect.fnUntraced", "Effect.gen"]
  lazyBodies?: boolean;          // default true
}
```

- `functionWrappers` lists the dotted names of calls whose first argument is
  the function a `const` is bound to. `W(body)` and `W(...)(body)` both match.
  The list replaces the default. Names are matched as written, so an aliased
  import such as `E.fn` needs its own entry.
- `deferredCallbacks` and `lazyBodies` decide what is evaluated at load, with
  the meaning they have in
  [`prefer-declaration-below-first-use`](prefer-declaration-below-first-use.md#options).
  Give both rules the same values.

## Valid

```ts
export function loadUser() {
  return readUser();
}

function readUser() {
  return "user";
}
```

```ts
class Service {
  public run() {
    return this.read();
  }

  private read() {
    return "value";
  }
}
```

```ts
function settingsError(message: string) {
  return new SettingsError(message);
}

function invalidSettingsFile() {
  return settingsError("The settings file is invalid"); // two callers share the helper
}

function databaseUnavailable() {
  return settingsError("Could not open the database");
}
```

```ts
export function endpoints(options: Options) {
  return { verify: sessionVerifier(options) };
}

function requireApiKey(key: string) {
  return key;
}

export function sessionVerifier(options: Options) { // below its caller, beside its helper
  return clientResolver(options);
}

function clientResolver(options: Options) {
  return options;
}
```

```ts
const loadSettings = Effect.fn("loadSettings")(function* () {
  return yield* readDirectory();
});

class Settings extends Context.Tag("Settings")<Settings, string>() {}

export const settingsLayer = Layer.effect(Settings, loadSettings()); // needs loadSettings above

export function startupError() { // may follow loadSettings
  return "startup";
}

function readDirectory() {
  return Effect.succeed("/etc/settings");
}
```

## Flagged

```ts
function readUser() {
  return "user";
}

export function loadUser() { // exported band must come first
  return readUser();
}
```

```ts
function readUser() {
  return "user";
}

function loadUser() {
  return readUser(); // caller must precede its callee
}
```

```ts
function step() {
  return "value";
}

export function read() { // exported, and no earlier function calls it
  return "value";
}
```

```ts
const noReceipt = () => ({ receipt: null });

export const openConversations = Effect.fn("openConversations")(function* () {
  return noReceipt(); // exported, and it follows an internal function
});

export const closeConversation = Effect.fn("closeConversation")(function* () {
  return noReceipt();
});
```

```ts
function decide() {
  return "decision";
}

function send(messages: string[]) {
  return messages.map(() => decide()); // the nested call belongs to send
}
```

```ts
function unavailable() {
  return "unavailable";
}

function send(effect: Effect.Effect<string, Changed>) {
  return Effect.catchTag(effect, "Changed", unavailable); // passed by name
}
```
