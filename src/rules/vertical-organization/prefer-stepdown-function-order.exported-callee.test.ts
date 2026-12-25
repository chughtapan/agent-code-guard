/**
 * @file Covers the stepdown layouts for exported functions that an earlier function calls.
 */

import { AST_NODE_TYPES } from "@typescript-eslint/utils";
import { preferStepdownFunctionOrder as rule } from "./prefer-stepdown-function-order.js";
import { stepdownRuleTester } from "./test-support/stepdown.js";

const ruleTester = stepdownRuleTester();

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
      name: "an earlier class method is a caller",
      code: `
        class Service { public run() { return read(); } }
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
      name: "a function the exported function calls back is not an earlier caller",
      code: `
        function parseTerm(depth: number): number { return parseExpression(depth - 1); }
        export function parseExpression(depth: number): number { return depth === 0 ? 0 : parseTerm(depth); }
      `,
      errors: [{
        message: "parseExpression belongs to the exported story band, which must precede an earlier internal declaration.",
      }],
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
