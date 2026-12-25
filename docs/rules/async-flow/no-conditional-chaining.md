# `agent-code-guard/no-conditional-chaining`

**What it flags:** functions that forward an optional or nullable
parameter to another call without first resolving it (an early-return
guard, default coalesce, or local shadow), unless the call goes to a
module-level function that resolves it.

**Why:** once a function accepts `id?: string` and passes that `id`
straight to `fetchUser(id)`, every downstream call has to keep carrying
the unresolved uncertainty or sprinkle in defensive checks. The
uncertainty should be resolved at the boundary; everything past the
boundary should receive a concrete value.

This rule warns because moving the parsing/normalization to the edge of
the workflow is real migration work.

## Before (flagged)

```ts
function loadUser(id?: string) {
  return fetchUser(id);
}
```

`id` is forwarded to `fetchUser` without ever being checked. The
downstream code has to handle the optional case again.

## After (preferred)

Resolve at the boundary, then forward a concrete value:

```ts
function parseUserId(id?: string) {
  if (id === undefined) return Effect.fail(new MissingUserIdError());
  return UserId(id);
}

function loadUser(id: UserId) {
  return fetchUser(id);
}
```

Functions named like parser/normalizer boundaries (`parse*`, `decode*`,
`normalize*`, `resolve*`, `read*`, `from*`) may accept unresolved inputs
without flagging — that is their job.

## Allowed: in-function resolution

The rule treats the parameter as resolved when it sees, before the
forwarding call, any of:

- An early-return / early-throw guard:
  `if (id === undefined) return ...;` or `throw ...;`
- A coalescing assignment back into the parameter: `id ??= "default";`
- A `const`/`let` shadow that hides the parameter name.

Any of these is enough — the rule is not flagging the optional declaration
itself, only the forward-without-resolve pattern.

```ts
function loadUser(id?: string) {
  if (id === undefined) return Effect.fail(new MissingUserIdError());
  return fetchUser(id);
}
```

```ts
function loadUser(id?: string) {
  id ??= "anonymous";
  return fetchUser(id);
}
```

```ts
function loadUser(id?: string) {
  const resolved = id ?? "anonymous";
  return fetchUser(resolved);
}
```

All three pass.

## Allowed: passing to the function that resolves it

A parameter may go, unresolved, to a module-level function whose job is
to resolve it. The rule accepts the call when the callee is a plain
identifier bound at module level in the same file and either:

- its name is a parser/normalizer boundary (`parse*`, `decode*`,
  `normalize*`, `resolve*`, `read*`, `from*`), whether it is declared or
  imported; or
- it is a function declaration, a `const` function, or a function
  wrapped in `Effect.fn` / `Effect.fnUntraced`, the parameter that
  receives the value is itself optional, nullable or defaulted, and the
  callee does not forward that parameter unresolved in turn, itself or
  from a function nested in it.

```ts
export function firewall(rules: readonly FirewallRule[]) {
  const check = (message: Message, context: FirewallCtx, timestamp?: number) =>
    checkNormAndRules(rules, message, context, timestamp);
  return { check };
}

const checkNormAndRules = Effect.fn("check")(function* (
  rules: readonly FirewallRule[],
  message: Message,
  context: FirewallCtx,
  timestamp?: number,
) {
  const checkedAt = timestamp ?? (yield* Clock.currentTimeMillis);
  // ...
});
```

```ts
const decodePrincipal = Schema.decodeUnknown(Schema.parseJson(Participant));

const checkSubscription = Effect.fnUntraced(function* (principal: string | null) {
  const subscriber = yield* decodePrincipal(principal);
  // ...
});
```

The absence is still resolved exactly once. A callee that passes the
value on again is a chain, and both functions are flagged:

```ts
function loadUser(id?: string) {
  return fetchUser(id);
}

function fetchUser(id?: string) {
  return queryUser(id);
}
```

Calls the rule cannot follow stay flagged: methods (`service.fetch(id)`),
functions declared inside another function, imported functions without a
boundary name, and functions built by any other wrapper.

## Options

The rule has no configuration.

## Disabling per-line

If a function legitimately forwards an unresolved parameter outside a
parser/normalizer boundary (e.g., a default-handler shim during a
migration), suppress with a written reason:

```ts
// eslint-disable-next-line agent-code-guard/no-conditional-chaining -- shim during v2 migration; remove after callers move to UserId
function loadUser(id?: string) {
  return fetchUser(id);
}
```
