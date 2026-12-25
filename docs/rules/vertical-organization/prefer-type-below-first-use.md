# `agent-code-guard/prefer-type-below-first-use`

This non-fixing rule keeps a file's types reading top-down. An internal `type`
or `interface` sits below the first declaration that uses it, or directly
above it, not at the top of the file. A type is erased when the module loads, so it can always move.

Values are placed by
[`prefer-values-above-functions`](prefer-values-above-functions.md) and
functions by
[`prefer-stepdown-function-order`](prefer-stepdown-function-order.md). Classes
are placed by no rule.

## What is reported

Every top-level statement after the imports is one declaration, unwrapped from
`export`. Overload signatures belong to their implementation. A `type` or an
`interface` `T` is reported when all of these hold:

1. `T` is not exported: not directly, not by an `export { }` or `export type {
   }` specifier.
2. `T` has a first user `U` and sits above it. `U` is the first declaration in
   file order that references `T`: a function, a constant annotated with it, a
   class that implements it, or another type. `U` declares a name, and `U` and
   `T` do not reference each other in a cycle.
3. `T` does not share its name with a value declared above `U`, as in `const
   Row = Schema.Struct(...)` beside `type Row = typeof Row.Type`. That type is
   read with its value and sits where the value does.
4. `T` is not derived, with `typeof`, from the declaration directly above it,
   as in `type ServerVariables = Config.Config.Success<typeof
   serverEnvironment>` below `const serverEnvironment`, `type RowType =
   Schema.Schema.Type<typeof Row>` or `type Name = (typeof NAMES)[number]`.
   That type is read with the value it describes. Several types derived from
   the same value may follow it one after another; a type that is not derived
   from it ends the run, and a derived type anywhere else is reported as
   before.
5. `T` does not sit directly above `U`. A contract type directly above the
   declaration it describes is read with it, as in `interface
   ClientAgentEndpoints` above `clientAgentEndpoints`. Other types whose
   first user is also `U` may sit between the two; any other declaration
   between them separates `T` from `U`.

Fix reports one at a time: a move can change the first user of another type.

The rule does not report an unreferenced type, a type that is below its first
user but not next to it, or a type whose first user is a statement with no
name. An ambient declaration (`declare const`, `declare function`, `declare
class`, `declare namespace`) describes a value that exists elsewhere and is
not ordered as a type.

## Options

```ts
{
  exported?: "exempt" | "check"; // default "exempt"
}
```

- `exported: "check"` applies the rule to exported types too.

## Valid

```ts
export function send(message: Message) {
  return message.sender.name;
}

interface Message { readonly sender: Sender }

interface Sender { readonly name: string }
```

```ts
export interface Receipt { readonly id: string } // exported

export function wait(receipt: Receipt) {
  return receipt.id;
}
```

```ts
const Row = Schema.Struct({ id: Schema.String });
type Row = typeof Row.Type; // beside the value of the same name

export function first(rows: readonly Row[]) {
  return rows[0];
}
```

```ts
const serverEnvironment = Config.all({ port: Config.number("PORT") });
type ServerVariables = Config.Config.Success<typeof serverEnvironment>; // derived from the value above

export function describe(variables: ServerVariables) {
  return variables.port;
}
```

```ts
type Role = "client" | "server";
interface Fields { readonly role: Role } // both directly above their first user

export function conversation(role: Role, fields: Fields) {
  return role + fields.role;
}
```

## Flagged

```ts
interface Sender { readonly name: string } // move below Message

export function send(message: Message) {
  return message.sender.name;
}

interface Message { readonly sender: Sender }
```

```ts
interface Settings { readonly port: number } // move below DEFAULTS, or directly above it

const HOST = "localhost";

const DEFAULTS: Settings = { port: 80 };

export function port() {
  return DEFAULTS.port;
}
```
