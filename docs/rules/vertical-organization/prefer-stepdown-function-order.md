# `agent-code-guard/prefer-stepdown-function-order`

This non-fixing rule keeps a file's function narrative in caller-before-callee
order without pretending that rearranging declarations is automatically safe.

It first reports independent story-band violations:

- Top-level exported functions precede unexported functions. A declaration is
  exported when it is directly exported, default exported, or named by a
  top-level local export specifier. Re-exports do not affect a local function.
- In each class body, constructors precede public/default-public/protected
  methods, which precede TypeScript `private` and ECMAScript `#private`
  methods.

An exported function may follow unexported functions when a function earlier in
the file calls it: it is then a step below its caller, and it can sit beside the
functions it calls. The caller can be any function, including an arrow or a
function passed to a wrapper. A call at module level, a recursive call, a call
from a function that the exported function itself calls back, and a call that
appears after the declaration do not count, so an exported function that no
earlier function calls still leads the file. Class methods have no such
allowance.

The rule then orders direct calls within the same band. A top-level
edge requires an unshadowed identifier that resolves to one eligible local
function declaration. A class edge requires `this.method()` or
`this.#method()` to name one own eligible method with matching staticness.
The class form is a navigation heuristic, not a claim about runtime dispatch.

Calls through aliases, imports, globals, computed members, `super`, optional
calls, inherited/class-qualified calls, and cross-file targets are ignored.
Nested functions, arrows, callbacks, function expressions, decorated methods,
accessors, fields, static blocks, abstract/signature-only methods, and overload
signatures are also excluded. Overload implementations remain eligible; their
signatures attach to that implementation rather than becoming graph vertices.

The graph deduplicates repeated calls, retains the earliest callsite for a
diagnostic, collapses cycles, and ignores intra-cycle edges. An edge is ordered
only when the caller component's last declaration occurs before the callee
component's first declaration.

A callee with a single caller has one place to sit, below that caller. A helper
that two or more functions call has no such place, so the rule accepts it
anywhere: above its callers, between them, or below them. The callers of a
top-level function are the functions that call it: top-level functions in any
band, class methods, arrows, and functions passed to a wrapper. A function
nested inside a top-level function belongs to that function. The callers of a
method are the eligible methods of its class, in any band. A call at module
level, members of the helper's own cycle, and the helper calling itself do not
count.

A caller inside a declaration cycle can already precede its callee while its
cycle still does not, because the constraint applies to the whole component. The
diagnostic names the cycle member that follows the callee, so the report states
the constraint that is actually violated rather than one that already holds.
Satisfy it by moving the callee below the entire cycle, or by breaking the
cycle.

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
