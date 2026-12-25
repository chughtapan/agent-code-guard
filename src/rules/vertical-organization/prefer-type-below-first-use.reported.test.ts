/**
 * @file Covers the types prefer-type-below-first-use reports and its
 * `exported` option.
 */

import { AST_NODE_TYPES } from "@typescript-eslint/utils";
import { preferTypeBelowFirstUse as rule } from "./prefer-type-below-first-use.js";
import { stepdownRuleTester } from "./test-support/stepdown.js";

const ruleTester = stepdownRuleTester();

ruleTester.run("prefer-type-below-first-use: reported types", rule, {
  valid: [
    {
      name: "exported types are exempt by default",
      code: `
        export interface Options { readonly limit: number }
        export function limit(options: Options) { return options.limit; }
      `,
      options: [{ exported: "exempt" }],
    },
  ],
  invalid: [
    {
      name: "an interface and a type above their first function",
      code: `
        interface Input { readonly id: string }
        type Output = { readonly text: string };
        const SUFFIX = "!";
        export function render(input: Input): Output { return { text: input.id + SUFFIX }; }
      `,
      errors: [
        { ...above("Input", "render"), line: 2, column: 19, endColumn: 24, type: AST_NODE_TYPES.Identifier },
        above("Output", "render"),
      ],
    },
    {
      name: "a type above the interface that uses it",
      code: `
        export function send(message: Message) { return message.state; }
        type State = "open" | "closed";
        type Other = number;
        interface Message { readonly state: State }
      `,
      errors: [above("State", "Message")],
    },
    {
      name: "a type above the constant that is annotated with it",
      code: `
        interface Settings { readonly port: number }
        const HOST = "localhost";
        const DEFAULTS: Settings = { port: 80 };
        export function port() { return DEFAULTS.port; }
      `,
      errors: [above("Settings", "DEFAULTS")],
    },
    {
      name: "a type above the class that implements it",
      code: `
        interface Reader { read(): string }
        const NAME = "file";
        export class FileReader implements Reader { read() { return "file"; } }
      `,
      errors: [above("Reader", "FileReader")],
    },
    {
      name: "a typeof type above its first user",
      code: `
        const shape = { side: 2 };
        const LIMIT = 3;
        type Shape = typeof shape;
        const EXTRA = 1;
        export function area(input: Shape) { return input.side * shape.side * LIMIT + EXTRA; }
      `,
      errors: [above("Shape", "area")],
    },
    {
      name: "a type derived from a value that does not sit directly above it",
      code: `
        const NAMES = ["a", "b"] as const;
        const LIMIT = 3;
        type Name = (typeof NAMES)[number];
        const EXTRA = 1;
        export function limit(name: Name) { return name.length + LIMIT + EXTRA; }
      `,
      errors: [above("Name", "limit")],
    },
    {
      name: "a type that is not derived from the value ends the run of derived types",
      code: `
        const NAMES = ["a", "b"] as const;
        type Name = (typeof NAMES)[number];
        type Limit = number;
        type Names = typeof NAMES;
        const EXTRA = 1;
        export function limit(name: Name, names: Names): Limit { return name.length + names.length + EXTRA; }
      `,
      errors: [above("Limit", "limit"), above("Names", "limit")],
    },
    {
      name: "a type derived from a value declared below it, and one that names the value only as a type",
      code: `
        type Name = (typeof NAMES)[number];
        const NAMES = ["a", "b"] as const;
        class Store {}
        type Stores = readonly Store[];
        const EXTRA = 1;
        export function limit(name: Name, stores: Stores) { return name.length + stores.length; }
      `,
      errors: [above("Name", "limit"), above("Stores", "limit")],
    },
    {
      name: "a type derived from a declarator that binds no name it queries",
      code: `
        registry.set("a", 1);
        type Registry = typeof registry;
        const EXTRA = 1;
        export function size(input: Registry) { return input.size; }
      `,
      errors: [above("Registry", "size")],
    },
    {
      name: "the first user is the earliest in the file, whatever order references resolve in",
      code: `
        type First = string;
        type Second = number;
        const EXTRA = 1;
        export function early(input: Second) { return input; }
        export function late(first: First, second: Second) { return first + String(second); }
      `,
      errors: [above("First", "late"), above("Second", "early")],
    },
    {
      name: "a first user among several declarations of one name",
      code: `
        interface Options { readonly limit: number }
        const EXTRA = 1;
        export function limit(options: Options) { return options.limit; }
        interface Options { readonly name: string }
      `,
      errors: [above("Options", "limit")],
    },
    {
      name: "a type named only by overload signatures is used by their implementation",
      code: `
        interface Parsed { readonly text: string }
        const EXTRA = 1;
        function parse(input: string): Parsed;
        function parse(input: number): Parsed;
        function parse(input: number | string) { return { text: String(input) }; }
        export function run() { return parse(1); }
      `,
      errors: [above("Parsed", "parse")],
    },
    {
      name: "a user that binds several names is named by all of them",
      code: `
        type Pair = { readonly first: number; readonly second: number };
        const EXTRA = 1;
        export const { first, second }: Pair = source;
      `,
      errors: [above("Pair", "first, second")],
    },
    {
      name: "a type that shares its name with a value declared below the type's first user",
      code: `
        type Row = typeof Row.Type;
        const EXTRA = 1;
        export function first(rows: readonly Row[]) { return rows[0]; }
        const Row = Schema.Struct({ id: Schema.String });
        export const decodeRow = Schema.decodeUnknown(Row);
      `,
      errors: [above("Row", "first")],
    },
    {
      name: "each type of a chain apart from its own first user",
      code: `
        interface Row { readonly id: string }
        type Count = number;
        type Rows = readonly Row[];
        const EXTRA = 1;
        export function first(rows: Rows): Count { return rows.length + EXTRA; }
      `,
      errors: [above("Row", "Rows"), above("Count", "first"), above("Rows", "first")],
    },
    {
      name: "a type of another declaration between a type and its first user",
      code: `
        interface Input { readonly id: string }
        type Limit = number;
        export function render(input: Input) { return input.id; }
        export function limit(): Limit { return 3; }
      `,
      errors: [above("Input", "render"), above("Limit", "limit")],
    },
    {
      name: "a re-export of another module's type does not export a local of that name",
      code: `
        type Helper = string;
        const EXTRA = 1;
        export type { Helper } from "./other.js";
        export function run(helper: Helper) { return helper; }
      `,
      errors: [above("Helper", "run")],
    },
    {
      name: "exported check reports exported types too, and still no value",
      code: `
        export const LIMIT = 3;
        export interface Options { readonly limit: number }
        type Internal = number;
        const EXTRA = 1;
        export function limit(options: Options): Internal { return options.limit + LIMIT; }
      `,
      options: [{ exported: "check" }],
      errors: [above("Options", "limit"), above("Internal", "limit")],
    },
    {
      name: "the top-level scope of a script",
      code: `
        type Limit = number;
        var extra = 1;
        function limit(): Limit { return 3; }
      `,
      languageOptions: { parserOptions: { sourceType: "script" } },
      errors: [above("Limit", "limit")],
    },
  ],
});

function above(name: string, user: string) {
  return { messageId: "typeAboveFirstUse" as const, data: { name, user } };
}
