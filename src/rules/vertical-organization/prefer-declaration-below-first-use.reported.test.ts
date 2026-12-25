/**
 * @file Covers the declarations prefer-declaration-below-first-use reports.
 */

import { AST_NODE_TYPES } from "@typescript-eslint/utils";
import { preferDeclarationBelowFirstUse as rule } from "./prefer-declaration-below-first-use.js";
import { stepdownRuleTester } from "./test-support/stepdown.js";

const ruleTester = stepdownRuleTester();

ruleTester.run("prefer-declaration-below-first-use: reported declarations", rule, {
  valid: [],
  invalid: [
    {
      name: "a constant above the only function that reads it",
      code: `
        const LIMIT = 3;
        export function limit() { return LIMIT; }
      `,
      errors: [{ ...above("LIMIT", "limit"), line: 2, column: 15, endColumn: 20, type: AST_NODE_TYPES.Identifier }],
    },
    {
      name: "a constant read inside an Effect.fn generator",
      code: `
        const LIMIT = 3;
        export const limit = Effect.fn("limit")(function* () { return LIMIT; });
      `,
      errors: [above("LIMIT", "limit")],
    },
    {
      name: "a constant read inside an Effect.fnUntraced generator behind a type assertion",
      code: `
        const LIMIT = 3;
        export const limit = Effect.fnUntraced(function* () { return LIMIT; } as Body)!;
      `,
      errors: [above("LIMIT", "limit")],
    },
    {
      name: "a constant read inside an Effect.gen",
      code: `
        const LIMIT = 3;
        export const program = Effect.gen(function* () { return LIMIT; });
      `,
      errors: [above("LIMIT", "program")],
    },
    {
      name: "a constant read inside an arrow function",
      code: `
        const LIMIT = 3;
        export const limit = () => LIMIT;
      `,
      errors: [above("LIMIT", "limit")],
    },
    {
      name: "a constant read inside a class method, accessor, constructor and instance field",
      code: `
        const NAME = "service";
        const LIMIT = 3;
        const SEED = 7;
        const START = 0;
        export class Service {
          count = START;
          constructor(readonly seed = SEED) {}
          get name() { return NAME; }
          limit() { return LIMIT; }
        }
      `,
      errors: [above("NAME", "Service"), above("LIMIT", "Service"), above("SEED", "Service"), above("START", "Service")],
    },
    {
      name: "a constant read inside a function nested in a function",
      code: `
        const LIMIT = 3;
        export function limits(rows: readonly number[]) { return rows.map((row) => row + LIMIT); }
      `,
      errors: [above("LIMIT", "limits")],
    },
    {
      name: "an interface and a type above their first function",
      code: `
        interface Input { readonly id: string }
        type Output = { readonly text: string };
        export function render(input: Input): Output { return { text: input.id }; }
      `,
      errors: [above("Input", "render"), above("Output", "render")],
    },
    {
      name: "a type above the interface that uses it",
      code: `
        export function send(message: Message) { return message.state; }
        type State = "open" | "closed";
        interface Message { readonly state: State }
      `,
      errors: [above("State", "Message")],
    },
    {
      name: "an internal class above its first user",
      code: `
        class Cache { readonly rows = new Map<string, string>(); }
        export function makeCache() { return new Cache(); }
      `,
      errors: [above("Cache", "makeCache")],
    },
    {
      name: "an internal enum and a declared value above their first user",
      code: `
        enum Level { Low, High }
        declare const VERSION: string;
        export function describe() { return VERSION + String(Level.High); }
      `,
      errors: [above("Level", "describe"), above("VERSION", "describe")],
    },
    {
      name: "a constant whose load dependent sits below the first user",
      code: `
        const BASE = 10;
        export function base() { return BASE; }
        export const doubled = BASE * 2;
      `,
      errors: [above("BASE", "base")],
    },
    {
      name: "the last schema of a chain is reported and the schema it is composed from is not",
      code: `
        const Address = Schema.Struct({ city: Schema.String });
        const Person = Schema.Struct({ address: Address });
        export function isPerson(input: unknown) { return Schema.is(Person)(input); }
      `,
      errors: [above("Person", "isPerson")],
    },
    {
      name: "a value is preferred over a type as the first user",
      code: `
        const shape = { side: 2 };
        type Shape = typeof shape;
        export function area(input: Shape) { return input.side * shape.side; }
      `,
      errors: [above("shape", "area"), above("Shape", "area")],
    },
    {
      name: "a value used only as a type takes its first type user",
      code: `
        const shape = { side: 2 };
        export function area(input: typeof shape) { return input.side; }
      `,
      errors: [above("shape", "area")],
    },
    {
      name: "a constant read only inside a type assertion is not evaluated",
      code: `
        const shape = { side: 2 };
        export const side = (input as typeof shape).side;
        export const other = (<typeof shape>input).side;
        export const checked = input satisfies typeof shape;
      `,
      errors: [above("shape", "side")],
    },
    {
      name: "a destructured declaration reports every name it binds",
      code: `
        const { first, second } = source;
        export function sum() { return first + second; }
      `,
      errors: [{ ...above("first, second", "sum"), type: AST_NODE_TYPES.ObjectPattern }],
    },
    {
      name: "what a lazy generator body reads does not hold a constant above a layer",
      code: `
        const DIRECTORY = "/etc/settings";
        const load = Effect.fn(function* () { return yield* readDirectory(); });
        export const settingsLayer = Layer.effect(Settings, load());
        function readDirectory() { return Effect.succeed(DIRECTORY); }
      `,
      errors: [above("DIRECTORY", "readDirectory")],
    },
    {
      name: "a function that is not a generator runs when a wrapper's result is called",
      code: `
        const DIRECTORY = "/etc/settings";
        const LABEL = "settings";
        const load = Effect.fn(() => readDirectory());
        export const settingsLayer = Layer.effect(Settings, load());
        function readDirectory() { return Effect.succeed(DIRECTORY); }
        export function label() { return LABEL; }
      `,
      errors: [above("LABEL", "label")],
    },
    {
      name: "each declarator of one statement is its own declaration",
      code: `
        let first = 1, second = first + 1;
        export function sum() { return first + second; }
      `,
      errors: [above("second", "sum")],
    },
    {
      name: "an auto-accessor field initializer runs when an instance is made",
      code: `
        const START = 0;
        export class Counter { accessor count = START; }
      `,
      errors: [above("START", "Counter")],
    },
    {
      name: "a first user among several declarations of one name",
      code: `
        interface Options { readonly limit: number }
        export function limit(options: Options) { return options.limit; }
        interface Options { readonly name: string }
      `,
      errors: [above("Options", "limit")],
    },
    {
      name: "a function below the first user does not hold a constant when nothing above calls it",
      code: `
        const ROWS = ["a", "b"];
        export function lookup(key: string) { return build().has(key); }
        function build() { return new Set(ROWS); }
        export const table = build();
      `,
      errors: [above("ROWS", "build")],
    },
    {
      name: "a constant read inside a method of a class that nothing uses at load",
      code: `
        const LIMIT = 3;
        export class Limits { static readonly unit = "s"; current() { return LIMIT; } }
        export const limits = new Limits();
      `,
      errors: [above("LIMIT", "Limits")],
    },
    {
      name: "a constant read inside a plain function that a wrapper keeps inside a value nothing calls at load",
      code: `
        const LIMIT = 3;
        export const handlers = { limit: Effect.fn(() => LIMIT) };
      `,
      errors: [above("LIMIT", "handlers")],
    },
    {
      name: "a type that shares its name with a value declared below the type's first user",
      code: `
        type Row = typeof Row.Type;
        export function first(rows: readonly Row[]) { return rows[0]; }
        const Row = Schema.Struct({ id: Schema.String });
        export const decodeRow = Schema.decodeUnknown(Row);
      `,
      errors: [above("Row", "first")],
    },
    {
      name: "a value built from literals above a statement that runs for its effect",
      code: `
        const NAMES = { first: "a", rest: ["b", \`c\`], sign: -1, read: () => 1 } as const;
        const count: number | undefined = undefined;
        let pending: string;
        console.info("starting");
        function report() { return [NAMES, count, pending]; }
      `,
      errors: [above("NAMES", "report"), above("pending", "report")],
    },
  ],
});

function above(name: string, user: string) {
  return { messageId: "declarationAboveFirstUse" as const, data: { name, user } };
}
