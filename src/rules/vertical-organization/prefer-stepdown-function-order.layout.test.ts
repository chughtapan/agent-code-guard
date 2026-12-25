/**
 * @file Covers the stepdown layouts for helpers with several callers and for exported functions that an earlier function calls.
 */

import { AST_NODE_TYPES } from "@typescript-eslint/utils";
import { preferStepdownFunctionOrder as rule } from "./prefer-stepdown-function-order.js";
import { stepdownRuleTester } from "./test-support/stepdown.js";

const ruleTester = stepdownRuleTester();

ruleTester.run("prefer-stepdown-function-order: shared helpers", rule, {
  valid: [
    {
      name: "social-harness main.ts: one error helper sits above the three functions that call it",
      code: `
        class SettingsError extends Error {}
        function settingsError(message: string) { return new SettingsError(message); }
        const required = (message: string) => settingsError(message);
        function invalidSettingsFile() { return settingsError("The server settings file is unreadable or invalid"); }
        function invalidNormsDirectory(reason: string) { return settingsError("The norms directory is invalid: " + reason); }
        function databaseUnavailable() { return settingsError("Could not open PostgreSQL."); }
      `,
    },
    {
      name: "a helper with two callers may sit between them",
      code: `
        function first() { return helper(); }
        function helper() { return "value"; }
        function second() { return helper(); }
      `,
    },
    {
      name: "a caller in another story band counts toward a shared helper",
      code: `
        export function run() { return helper(); }
        function helper() { return "value"; }
        function other() { return helper(); }
      `,
    },
    {
      name: "two members of one cycle are two callers of a helper outside it",
      code: `
        function helper() { return "value"; }
        function first() { second(); return helper(); }
        function second() { first(); return helper(); }
      `,
    },
    {
      name: "a four-member cycle keeps every member in one component",
      code: `
        function first() { return second(); }
        function second() { return third(); }
        function third() { return fourth(); }
        function fourth() { return first(); }
      `,
    },
    {
      name: "a call through another object is not a this-method edge",
      code: `
        class Service {
          public read() { return "value"; }
          public run() { const other = this; return other.read(); }
        }
      `,
    },
    {
      name: "a private method with two calling methods may sit above them",
      code: `
        class Service {
          private read() { return "value"; }
          private first() { return this.read(); }
          private second() { return this.read(); }
        }
      `,
    },
    {
      name: "a public caller counts toward a shared private method",
      code: `
        class Service {
          public run() { return this.read(); }
          private read() { return "value"; }
          private other() { return this.read(); }
        }
      `,
    },
  ],
  invalid: [
    {
      name: "a helper above its only caller is still reported beside a shared helper",
      code: `
        function shared() { return "value"; }
        function single() { return "value"; }
        function first() { shared(); return single(); }
        function second() { return shared(); }
      `,
      errors: [{
        message: "first must precede its direct local callee single in the internal story band.",
        line: 4,
        column: 45,
        type: AST_NODE_TYPES.CallExpression,
      }],
      output: null,
    },
    {
      name: "a recursive helper does not count itself as a second caller",
      code: `
        function walk(depth: number) { return depth === 0 ? 0 : walk(depth - 1); }
        function run() { return walk(3); }
      `,
      errors: [{ message: "run must precede its direct local callee walk in the internal story band." }],
      output: null,
    },
    {
      name: "a member of the callee's own cycle does not count as a second caller",
      code: `
        function first() { return second(); }
        function second() { return first(); }
        function run() { return first(); }
      `,
      errors: [{ message: "run must precede its direct local callee first in the internal story band." }],
      output: null,
    },
    {
      name: "callers outside eligible functions do not count toward a shared helper",
      code: `
        function helper() { return "value"; }
        const viaArrow = () => helper();
        helper();
        function only() { return helper(); }
      `,
      errors: [{ message: "only must precede its direct local callee helper in the internal story band." }],
      output: null,
    },
    {
      name: "a private method above its only calling method is still reported",
      code: `
        class Service {
          private read() { return "value"; }
          private load() { return this.read(); }
        }
      `,
      errors: [{ message: "load must precede its direct local callee read in the private story band." }],
      output: null,
    },
  ],
});

ruleTester.run("prefer-stepdown-function-order: exported callees", rule, {
  valid: [
    {
      name: "social-harness pap adapter: an exported function sits below its caller beside its own helpers",
      code: `
        declare function traced<A>(body: A): A;
        export const clientAgentEndpoints = traced(function* (options: SessionOptions) {
          return { verifyClient: sessionVerifier(options) };
        });
        function requireApiKey(apiKey: string) { return apiKey; }
        export function sessionVerifier(options: SessionOptions) {
          const resolveClient = clientResolver(options);
          return (request: Request) => verifySession(resolveClient, request);
        }
        function clientResolver(options: SessionOptions) { return options; }
        const verifySession = traced(function* (resolveClient: SessionOptions, request: Request) {
          return [resolveClient, request];
        });
        interface SessionOptions { readonly identifier: string }
      `,
    },
    {
      name: "an exported function called by an earlier exported function may follow internal functions",
      code: `
        export function load() { return step() + read(); }
        function step() { return "value"; }
        export function read() { return "value"; }
      `,
    },
    {
      name: "an earlier arrow function is a caller",
      code: `
        export const load = () => read();
        function step() { return "value"; }
        export function read() { return "value"; }
      `,
    },
    {
      name: "an earlier internal function is a caller",
      code: `
        function step() { return read(); }
        function read() { return "value"; }
        export { read };
      `,
    },
  ],
  invalid: [
    {
      name: "an exported function that no function calls still leads the internal functions",
      code: `
        export function load() { return step(); }
        function step() { return "value"; }
        export function read() { return "value"; }
      `,
      errors: [{
        message: "read belongs to the exported story band, which must precede an earlier internal declaration.",
        line: 4,
        column: 25,
        type: AST_NODE_TYPES.Identifier,
      }],
      output: null,
    },
    {
      name: "a caller declared later does not place an exported function below it",
      code: `
        function step() { return "value"; }
        export function read() { return "value"; }
        export function load() { return read(); }
      `,
      errors: [
        { message: "read belongs to the exported story band, which must precede an earlier internal declaration." },
        { message: "load belongs to the exported story band, which must precede an earlier internal declaration." },
        { message: "load must precede its direct local callee read in the exported story band." },
      ],
      output: null,
    },
    {
      name: "a module-level call is not a caller",
      code: `
        const started = main();
        function step() { return "value"; }
        export function main() { return "value"; }
      `,
      errors: [{ messageId: "declarationOutOfStoryBand" }],
      output: null,
    },
    {
      name: "recursion is not an earlier caller",
      code: `
        function step() { return "value"; }
        export function walk(depth: number) { return depth === 0 ? 0 : walk(depth - 1); }
      `,
      errors: [{ messageId: "declarationOutOfStoryBand" }],
      output: null,
    },
    {
      name: "an earlier call to a shadowing binding is not a caller",
      code: `
        export function load(read: () => string) { return read(); }
        function step() { return "value"; }
        export function read() { return "value"; }
      `,
      errors: [{ messageId: "declarationOutOfStoryBand" }],
      output: null,
    },
    {
      name: "a public method called by an earlier method still precedes private methods",
      code: `
        class Service {
          public run() { return this.read(); }
          private step() { return "value"; }
          public read() { return "value"; }
        }
      `,
      errors: [{
        message: "read belongs to the public/protected story band, which must precede an earlier private declaration.",
      }],
      output: null,
    },
  ],
});
