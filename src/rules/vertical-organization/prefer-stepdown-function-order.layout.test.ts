/**
 * @file Covers the stepdown layouts for helpers with several callers.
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
      name: "a function passed to a wrapper is a second caller",
      code: `
        declare function traced<A>(body: A): A;
        function invalid(message: string) { return message; }
        const load = traced(function* () { return invalid("load"); });
        function other() { return invalid("other"); }
      `,
    },
    {
      name: "an arrow function is a second caller",
      code: `
        function invalid(message: string) { return message; }
        const load = () => invalid("load");
        function other() { return invalid("other"); }
      `,
    },
    {
      name: "a class method is a second caller of a top-level helper",
      code: `
        function invalid(message: string) { return message; }
        class Service { public run() { return invalid("run"); } }
        function other() { return invalid("other"); }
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
      name: "a module-level call does not count toward a shared helper",
      code: `
        function helper() { return "value"; }
        helper();
        function only() { return helper(); }
      `,
      errors: [{ message: "only must precede its direct local callee helper in the internal story band." }],
      output: null,
    },
    {
      name: "functions nested in the only caller are not further callers",
      code: `
        function helper() { return "value"; }
        function only() {
          const viaFunction = function () { return helper(); };
          const viaArrow = () => helper();
          return helper() + viaFunction() + viaArrow();
        }
      `,
      errors: [{ message: "only must precede its direct local callee helper in the internal story band.", line: 4 }],
      output: null,
    },
    {
      name: "a function nested in the helper itself is not a second caller",
      code: `
        function helper(depth: number): () => number { return () => helper(depth - 1)(); }
        function only() { return helper(3); }
      `,
      errors: [{ message: "only must precede its direct local callee helper in the internal story band." }],
      output: null,
    },
    {
      name: "a cycle member in another story band does not count as a second caller",
      code: `
        export function entry(): string { return helper(); }
        function helper(): string { return entry(); }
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
