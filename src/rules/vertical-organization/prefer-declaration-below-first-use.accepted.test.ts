/**
 * @file Covers the layouts prefer-declaration-below-first-use accepts without
 * a load-order reason: exported declarations, declarations already below their
 * first user, and declarations it does not order.
 */

import { preferDeclarationBelowFirstUse as rule } from "./prefer-declaration-below-first-use.js";
import { stepdownRuleTester } from "./test-support/stepdown.js";

const ruleTester = stepdownRuleTester();

ruleTester.run("prefer-declaration-below-first-use: accepted layouts", rule, {
  valid: [
    {
      name: "an exported constant, type and class above their users",
      code: `
        export const MAXIMUM_WAIT_SECONDS = 30;
        export interface Receipt { readonly id: string }
        export class ConversationError extends Error {}
        export function wait(receipt: Receipt) {
          return receipt.id.length > MAXIMUM_WAIT_SECONDS ? new ConversationError() : null;
        }
      `,
    },
    {
      name: "a declaration exported by a specifier, as a type, or as the default",
      code: `
        const LIMIT = 3;
        type Options = { readonly limit: number };
        class Service { limit = LIMIT; }
        function make(options: Options) { return options.limit > LIMIT ? new Service() : null; }
        export { LIMIT, make };
        export type { Options };
        export default Service;
      `,
    },
    {
      name: "a constant already below its first user",
      code: `
        export function limit() { return LIMIT; }
        const LIMIT = 3;
      `,
    },
    {
      name: "a constant with two users sits below the first",
      code: `
        export function first() { return LIMIT; }
        const LIMIT = 3;
        export function second() { return LIMIT + 1; }
      `,
    },
    {
      name: "a type used by a type that sits below its own user",
      code: `
        export function send(message: Message) { return message.sender.name; }
        interface Message { readonly sender: Sender }
        interface Sender { readonly name: string }
      `,
    },
    {
      name: "mutually recursive types",
      code: `
        type Tree = { readonly children: readonly Branch[] };
        type Branch = { readonly tree: Tree };
        export function depth(tree: Tree) { return tree.children.length; }
      `,
    },
    {
      name: "a typeof type above the value it names",
      code: `
        export function area(input: Shape) { return input.side * 2; }
        type Shape = typeof shape;
        const shape = { side: 2 };
      `,
    },
    {
      name: "an unreferenced declaration",
      code: `
        const UNUSED = 1;
        type Unused = string;
        export function run() { return 1; }
      `,
    },
    {
      name: "a shadowed name is not a use",
      code: `
        const name = "outer";
        export function greet(name: string) { return name; }
        export function label() { const name = "inner"; return name; }
      `,
    },
    {
      name: "overload signatures belong to their implementation",
      code: `
        export function read(input: string): Output;
        export function read(input: number): Output;
        export function read(input: number | string): Output { return { text: String(input) }; }
        interface Output { readonly text: string }
        function parse(input: string): Parsed;
        function parse(input: number): Parsed;
        function parse(input: number | string): Parsed { return { text: String(input) }; }
        export function run() { return parse(1); }
        interface Parsed { readonly text: string }
      `,
    },
    {
      name: "a function is left to prefer-stepdown-function-order",
      code: `
        function helper() { return 1; }
        const twice = () => helper() * 2;
        export function run() { return twice(); }
      `,
    },
    {
      name: "a first user that declares no name is not reported",
      code: `
        const LIMIT = 3;
        registry.register(Effect.gen(function* () { return LIMIT; }));
      `,
    },
    {
      name: "a schema and the type of the same name resolve separately",
      code: `
        export function decode(input: unknown): Row { return Schema.decodeUnknownSync(Row)(input); }
        const Row = Schema.Struct({ id: Schema.String });
        type Row = typeof Row.Type;
      `,
    },
    {
      name: "a default-exported expression evaluates what it names",
      code: `
        const settings = { port: 80 };
        export default defineConfig(settings);
        export function port() { return settings.port; }
      `,
    },
    {
      name: "an export assignment and a namespace export are exports",
      code: `
        const settings = { port: 80 };
        export function port() { return settings.port; }
        export = settings;
        export as namespace Settings;
      `,
    },
    {
      name: "a computed key of an interface names a value outside typeof",
      code: `
        declare const BRAND: unique symbol;
        export function brand(value: Branded) { return value; }
        interface Branded { readonly [BRAND]: "Branded" }
      `,
    },
    {
      name: "imports and re-exports are not declarations",
      code: `
        import { helper } from "./helper.js";
        import legacy = require("./legacy.js");
        export * from "./other.js";
        export { helper };
        export function run() { return helper(legacy); }
      `,
    },
    {
      name: "a type reference does not use the value of the same name",
      code: `
        const Row = 1;
        export function id(row: Row) { return row.id; }
        type Row = { readonly id: string };
      `,
    },
    {
      name: "a value reference does not use the type of the same name",
      code: `
        type Row = { readonly id: string };
        export function row() { return Row; }
        const Row = 1;
      `,
    },
    {
      name: "a destructured declaration is exported when one of its names is",
      code: `
        const { first, second } = source;
        export function sum() { return first + second; }
        export { first };
      `,
    },
    {
      name: "a constant used only by a declaration above it",
      code: `
        export const program = Effect.gen(function* () { return LIMIT; });
        const LIMIT = 3;
        export function limit() { return LIMIT; }
      `,
    },
    {
      name: "a type beside the schema it shares its name with",
      code: `
        const Allowed = Schema.Struct({ id: Schema.String });
        type Allowed = typeof Allowed.Type;
        export type Outcome = Allowed | undefined;
        export const Outcome = Schema.UndefinedOr(Allowed);
      `,
    },
    {
      name: "a constant a decorated method reads, since a decorator may call the method",
      code: `
        const LIMIT = 3;
        export class Limits { @eager static current() { return read(); } }
        function read() { return LIMIT; }
      `,
    },
    {
      name: "a constant an enum initializer reads through a hoisted function",
      code: `
        const LIMIT = 3;
        export enum Limits { Current = read() }
        function read() { return LIMIT; }
      `,
    },
    {
      name: "a constant a namespace member reads through a hoisted function",
      code: `
        const LIMIT = 3;
        namespace Limits { export function current() { return read(); } }
        export const current = Limits.current();
        function read() { return LIMIT; }
      `,
    },
    {
      name: "a computed value above a statement that runs for its effect",
      code: `
        const started = Date.now();
        console.info("starting");
        function report() { return Date.now() - started; }
      `,
    },
  ],
  invalid: [],
});
