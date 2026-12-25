/**
 * @file Covers the values prefer-values-above-functions reports: a variable or
 * an enum below a function, or below a class that reads it.
 */

import { AST_NODE_TYPES } from "@typescript-eslint/utils";
import { preferValuesAboveFunctions as rule } from "./prefer-values-above-functions.js";
import { stepdownRuleTester } from "./test-support/stepdown.js";

const ruleTester = stepdownRuleTester();

ruleTester.run("prefer-values-above-functions: reported values", rule, {
  valid: [],
  invalid: [
    {
      name: "a constant below the function that reads it",
      code: `
        export function limit() { return LIMIT; }
        const LIMIT = 3;
      `,
      errors: [{
        message: "LIMIT is a value declared below the function limit. Move it above limit, with the values at the top of the file.",
        line: 3,
        column: 15,
        endColumn: 20,
        type: AST_NODE_TYPES.Identifier,
      }],
    },
    {
      name: "a constant below a function that does not read it",
      code: `
        export function run() { return "ran"; }
        const UNUSED = 3;
      `,
      errors: [belowFunction("UNUSED", "run")],
    },
    {
      name: "an exported constant below a function",
      code: `
        export function wait(seconds: number) { return Math.min(seconds, MAXIMUM_WAIT_SECONDS); }
        export const MAXIMUM_WAIT_SECONDS = 30;
      `,
      errors: [belowFunction("MAXIMUM_WAIT_SECONDS", "wait")],
    },
    {
      name: "a constant below a const arrow and below a wrapped generator",
      code: `
        const limit = () => LIMIT;
        const LIMIT = 3;
      `,
      errors: [belowFunction("LIMIT", "limit")],
    },
    {
      name: "a constant below an Effect.fn function behind a type assertion",
      code: `
        export const fetchUser = Effect.fnUntraced(function* () { return RETRIES; } as Body)!;
        const RETRIES = 3;
      `,
      errors: [belowFunction("RETRIES", "fetchUser")],
    },
    {
      name: "the message names the first function of the file",
      code: `
        const FIRST = 1;
        export function early() { return FIRST; }
        function middle() { return SECOND; }
        const SECOND = 2;
        function late() { return THIRD; }
        const THIRD = 3;
      `,
      errors: [belowFunction("SECOND", "early"), belowFunction("THIRD", "early")],
    },
    {
      name: "a schema and the decoder built from it below a function",
      code: `
        export function read(input: unknown) { return decode(input); }
        const Settings = Schema.Struct({ port: Schema.Number });
        const decode = Schema.decodeUnknown(Settings);
      `,
      errors: [belowFunction("Settings", "read"), belowFunction("decode", "read")],
    },
    {
      name: "an enum below a function, exported or not",
      code: `
        export function high() { return [Level.High, Mode.On]; }
        enum Level { Low, High }
        export enum Mode { Off = "off", On = "on" }
      `,
      errors: [
        { ...belowFunction("Level", "high"), type: AST_NODE_TYPES.Identifier },
        belowFunction("Mode", "high"),
      ],
    },
    {
      name: "a let, a var and a let bound to a function are values",
      code: `
        export function next() { counter += 1; return handler(legacy + counter); }
        let counter = 0;
        var legacy = 1;
        let handler = (value: number) => value;
      `,
      errors: [belowFunction("counter", "next"), belowFunction("legacy", "next"), belowFunction("handler", "next")],
    },
    {
      name: "each declarator of one statement is its own value",
      code: `
        export function sum() { return first + second; }
        let first = 1, second = first + 1;
      `,
      errors: [belowFunction("first", "sum"), belowFunction("second", "sum")],
    },
    {
      name: "a destructured declaration reports every name it binds",
      code: `
        export function sum() { return first + second + head; }
        const { first, second } = source;
        const [head] = rows;
      `,
      errors: [
        { ...belowFunction("first, second", "sum"), type: AST_NODE_TYPES.ObjectPattern },
        { ...belowFunction("head", "sum"), type: AST_NODE_TYPES.ArrayPattern },
      ],
    },
    {
      name: "an as const object that holds arrow functions is a value",
      code: `
        export function format(kind: Kind, value: string) { return FORMATTERS[kind](value); }
        const FORMATTERS = { upper: (value: string) => value.toUpperCase(), lower: (value: string) => value.toLowerCase() } as const;
      `,
      errors: [belowFunction("FORMATTERS", "format")],
    },
    {
      name: "a table of hoisted functions can sit above them",
      code: `
        export function dispatch(kind: Kind) { return HANDLERS[kind](); }
        function open() { return "open"; }
        function close() { return "close"; }
        const HANDLERS = { open, close };
      `,
      errors: [belowFunction("HANDLERS", "dispatch")],
    },
    {
      name: "a value built by a hoisted function, and the value that function reads",
      code: `
        export function lookup(key: string) { return table.has(key); }
        function build() { return new Set(ROWS); }
        const ROWS = ["a", "b"];
        const table = build();
      `,
      errors: [belowFunction("ROWS", "lookup"), belowFunction("table", "lookup")],
    },
    {
      name: "an ambient declared constant below a function",
      code: `
        export function version() { return VERSION; }
        declare const VERSION: string;
      `,
      errors: [belowFunction("VERSION", "version")],
    },
    {
      name: "a default-exported function has no name to give",
      code: `
        export default function () { return LIMIT; }
        const LIMIT = 3;
      `,
      errors: [{
        message: "LIMIT is a value declared below the function the default export. Move it above the default export, with the values at the top of the file.",
      }],
    },
    {
      name: "a constant below the class that reads it in a method",
      code: `
        export class Limits { current() { return LIMIT; } }
        const LIMIT = 3;
      `,
      errors: [{
        message: "LIMIT is a value declared below Limits, which reads it or a value built from it. Move it above Limits.",
      }],
    },
    {
      name: "a constant below the class expression and the namespace that read it",
      code: `
        const Limits = class { current() { return LIMIT; } };
        const LIMIT = 3;
        namespace Defaults { export function port() { return PORT; } }
        const PORT = 80;
      `,
      errors: [belowReader("LIMIT", "Limits"), belowReader("PORT", "Defaults")],
    },
    {
      name: "a constant the class reads through a value built from it",
      code: `
        export class Limits { current() { return DOUBLE; } }
        const UNRELATED = 1;
        const LIMIT = 3;
        const DOUBLE = LIMIT * 2;
      `,
      errors: [belowReader("LIMIT", "Limits"), belowReader("DOUBLE", "Limits")],
    },
    {
      name: "a function above outranks a class that reads the value",
      code: `
        export class Limits { current() { return LIMIT; } }
        function helper() { return 1; }
        const LIMIT = 3;
      `,
      errors: [belowReader("LIMIT", "Limits")],
    },
    {
      name: "a value built from literals moves across a statement that runs for its effect, and a computed one does not",
      code: `
        function report() { return [NAMES, count, pending, Level.Low]; }
        console.info("starting");
        const NAMES = { first: "a", rest: ["b", \`c\`], sign: -1, read: () => 1 } as const;
        const count: number | undefined = undefined;
        let pending: string;
        enum Level { Low, High = 2, Top = "top" }
      `,
      errors: [
        belowFunction("NAMES", "report"),
        belowFunction("pending", "report"),
        belowFunction("Level", "report"),
      ],
    },
    {
      name: "a statement that runs for its effect above the function holds nothing",
      code: `
        console.info("starting");
        function report() { return started; }
        const started = Date.now();
      `,
      errors: [belowFunction("started", "report")],
    },
    {
      name: "the top-level scope of a script",
      code: `
        function limit() { return LIMIT; }
        const LIMIT = 3;
      `,
      languageOptions: { parserOptions: { sourceType: "script" } },
      errors: [belowFunction("LIMIT", "limit")],
    },
  ],
});

function belowFunction(name: string, above: string) {
  return { messageId: "valueBelowFunction" as const, data: { name, above } };
}

function belowReader(name: string, above: string) {
  return { messageId: "valueBelowReader" as const, data: { name, above } };
}
