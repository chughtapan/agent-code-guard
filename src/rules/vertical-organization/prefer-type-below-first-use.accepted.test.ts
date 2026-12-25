/**
 * @file Covers the layouts prefer-type-below-first-use accepts: exported
 * types, types already below their first user, types beside the value they
 * share a name with or are derived from, and declarations that are not types.
 */

import { preferTypeBelowFirstUse as rule } from "./prefer-type-below-first-use.js";
import { stepdownRuleTester } from "./test-support/stepdown.js";

const ruleTester = stepdownRuleTester();

ruleTester.run("prefer-type-below-first-use: accepted layouts", rule, {
  valid: [
    {
      name: "an exported type and interface above their users",
      code: `
        export interface Receipt { readonly id: string }
        export type Outcome = Receipt | undefined;
        export function wait(receipt: Receipt): Outcome { return receipt; }
      `,
    },
    {
      name: "a type exported by a specifier or by a type-only specifier",
      code: `
        type Options = { readonly limit: number };
        interface Result { readonly limit: number }
        export function make(options: Options): Result { return options; }
        export { type Result };
        export type { Options };
      `,
    },
    {
      name: "a contract type directly above the declaration it describes",
      code: `
        const LIMIT = 3;
        interface ClientAgentEndpoints { readonly paths: readonly string[] }
        export function clientAgentEndpoints(): ClientAgentEndpoints { return { paths: [String(LIMIT)] }; }
        type McpHandler = ReturnType<typeof createMcpHandler>;
        export const mcpHandler: (input: string) => McpHandler = build;
        interface Reader { read(): string }
        export class FileReader implements Reader { read() { return "file"; } }
      `,
    },
    {
      name: "several types directly above the declaration that first uses each of them",
      code: `
        type Role = "client" | "server";
        interface Fields { readonly role: Role }
        type Shown = string;
        function conversation(role: Role, fields: Fields): Shown { return role + fields.role; }
        export function run() { return conversation("client", { role: "client" }); }
      `,
    },
    {
      name: "a chain of types, each directly above its first user",
      code: `
        type Condition = string;
        interface Step { readonly when: Condition }
        export function declared(step: Step) { return step.when; }
      `,
    },
    {
      name: "a type already below its first user",
      code: `
        export function limit(options: Options) { return options.limit; }
        interface Options { readonly limit: number }
      `,
    },
    {
      name: "a type with two users sits below the first",
      code: `
        export function first(options: Options) { return options.limit; }
        interface Options { readonly limit: number }
        export function second(options: Options) { return options.limit + 1; }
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
      name: "a typeof type above the value it names uses that value, not the reverse",
      code: `
        export function area(input: Shape) { return input.side * 2; }
        type Shape = typeof shape;
        const shape = { side: 2 };
      `,
    },
    {
      name: "an unreferenced type",
      code: `
        type Unused = string;
        export function run() { return 1; }
      `,
    },
    {
      name: "a type parameter of the same name is not a use",
      code: `
        type Row = { readonly id: string };
        export function first<Row>(rows: readonly Row[]) { return rows[0]; }
      `,
    },
    {
      name: "a type whose first user declares no name",
      code: `
        type Row = { readonly id: string };
        registry.register<Row>("row");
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
      name: "a type beside the class it shares its name with",
      code: `
        class Settings { readonly port = 80; }
        interface Settings { readonly host: string }
        export function host(settings: Settings) { return settings.host; }
      `,
    },
    {
      name: "a type derived from a value with typeof, directly below that value",
      code: `
        const serverEnvironment = Config.all({ port: Config.number("PORT") });
        type ServerVariables = Config.Config.Success<typeof serverEnvironment>;
        const NAMES = ["a", "b"] as const;
        type Name = (typeof NAMES)[number];
        export function load(variables: ServerVariables, name: Name) { return [variables.port, name]; }
      `,
    },
    {
      name: "several types derived from one value, one after another",
      code: `
        const Row = Schema.Struct({ id: Schema.String });
        type RowType = Schema.Schema.Type<typeof Row>;
        type RowEncoded = typeof Row.Encoded;
        interface Rows { readonly rows: ReadonlyArray<typeof Row.Type> }
        export function first(rows: Rows, encoded: RowEncoded): RowType { return rows.rows[0] ?? encoded; }
      `,
    },
    {
      name: "a type derived from the function or the class directly above it",
      code: `
        const deployment = Effect.fnUntraced(function* () { return 1; });
        type Deployment = ReturnType<typeof deployment>;
        class Store { static readonly rows = ["a"]; }
        type Rows = typeof Store.rows;
        export function run(first: Deployment, rows: Rows) { return [first, rows]; }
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
      name: "a constant, an enum and a class are not ordered by this rule",
      code: `
        const LIMIT = 3;
        enum Level { Low, High }
        class Cache { readonly rows = new Map<string, string>(); }
        export function describe() { return [LIMIT, Level.High, new Cache()]; }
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
      name: "an ambient declaration describes a value, so it is not ordered as a type",
      code: `
        declare const VERSION: string;
        declare function read(key: string): string;
        declare class Store { get(key: string): string; }
        declare namespace Flags { const debug: boolean; }
        export function describe(store: Store) { return VERSION + read("a") + store.get("b") + String(Flags.debug); }
      `,
    },
    {
      name: "overload signatures belong to their implementation",
      code: `
        export function read(input: string): Output;
        export function read(input: number): Output;
        export function read(input: number | string): Output { return { text: String(input) }; }
        interface Output { readonly text: string }
      `,
    },
  ],
  invalid: [],
});
