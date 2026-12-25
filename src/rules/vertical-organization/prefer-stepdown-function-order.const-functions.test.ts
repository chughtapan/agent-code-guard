/**
 * @file Covers stepdown ordering for functions bound to a `const`: arrows,
 * function expressions and function-wrapper calls, as callers, callees and
 * exported entry points.
 */

import { AST_NODE_TYPES } from "@typescript-eslint/utils";
import { preferStepdownFunctionOrder as rule } from "./prefer-stepdown-function-order.js";
import { stepdownRuleTester } from "./test-support/stepdown.js";

const ruleTester = stepdownRuleTester();

ruleTester.run("prefer-stepdown-function-order: const functions", rule, {
  valid: [
    {
      name: "a const arrow sits below its caller",
      code: `
        function run() { return read(); }
        const read = () => "value";
      `,
    },
    {
      name: "wrapped generators sit below their callers",
      code: `
        const run = Effect.fn("run")(function* () { return yield* read(); });
        const read = Effect.fnUntraced(function* () { return yield* decode(); });
        const decode = Effect.fn(function* () { return "value"; });
      `,
    },
    {
      name: "exported const functions lead the internal functions",
      code: `
        export const open = Effect.fn("open")(function* () { return step(); });
        export const close = Effect.fnUntraced(function* () { return step(); });
        export const reset = () => step();
        function step() { return "value"; }
      `,
    },
    {
      name: "an exported const function may sit below the const function that calls it",
      code: `
        export const load = () => read();
        function step() { return "value"; }
        export const read = () => "value";
      `,
    },
    {
      name: "a let binding is not a function",
      code: `
        let read = () => "value";
        function run() { return read(); }
      `,
    },
    {
      name: "a const bound to an unknown wrapper is not a function",
      code: `
        declare function traced<A>(body: A): A;
        const read = traced(function* () { return "value"; });
        function run() { return read(); }
      `,
    },
    {
      name: "a const bound to a wrapper call without a function argument is not a function",
      code: `
        const read = Effect.fn("read");
        const other = Effect.fn();
        function run() { return read(other); }
      `,
    },
    {
      name: "a destructured const is not a function",
      code: `
        const { read } = () => "value";
        function run() { return read(); }
      `,
    },
    {
      name: "the functionWrappers option replaces the default wrappers",
      options: [{ functionWrappers: ["traced"] }],
      code: `
        const read = Effect.fn("read")(function* () { return "value"; });
        function run() { return read(); }
      `,
    },
  ],
  invalid: [
    {
      name: "a const arrow above its only caller is reported",
      code: `
        const read = () => "value";
        function run() { return read(); }
      `,
      errors: [{ message: "run must precede its direct local callee read in the internal story band.", line: 3, column: 33, type: AST_NODE_TYPES.CallExpression }],
      output: null,
    },
    {
      name: "a const function expression above its only caller is reported",
      code: `
        const read = function () { return "value"; };
        function run() { return read(); }
      `,
      errors: [{ message: "run must precede its direct local callee read in the internal story band." }],
      output: null,
    },
    {
      name: "a type-wrapped const arrow is a function",
      code: `
        const read = (() => "value") satisfies () => string;
        const decode = (<A>(value: A) => value) as (value: unknown) => unknown;
        function run() { return decode(read()); }
      `,
      errors: [
        { message: "run must precede its direct local callee decode in the internal story band." },
        { message: "run must precede its direct local callee read in the internal story band." },
      ],
      output: null,
    },
    {
      name: "wrapped generators above their only callers are reported",
      code: `
        const decode = Effect.fn(function* () { return "value"; });
        const read = Effect.fnUntraced(function* () { return yield* decode(); });
        const run = Effect.fn("run")(function* () { return yield* read(); });
      `,
      errors: [
        { message: "read must precede its direct local callee decode in the internal story band.", line: 3 },
        { message: "run must precede its direct local callee read in the internal story band.", line: 4 },
      ],
      output: null,
    },
    {
      name: "an exported const arrow below an internal function is reported at its name",
      code: `
        function step() { return "value"; }
        export const read = () => "value";
      `,
      errors: [{
        message: "read belongs to the exported story band, which must precede an earlier internal declaration.",
        line: 3,
        column: 22,
        endLine: 3,
        endColumn: 26,
        type: AST_NODE_TYPES.Identifier,
      }],
      output: null,
    },
    {
      name: "social-harness conversations.ts: an exported wrapped generator below a shared internal arrow",
      code: `
        const noReceipt = () => ({ receipt: null });
        export const openConversations = Effect.fn("openConversations")(function* () { return noReceipt(); });
        export const closeConversation = Effect.fnUntraced(function* () { return noReceipt(); });
      `,
      errors: [
        { message: "openConversations belongs to the exported story band, which must precede an earlier internal declaration." },
        { message: "closeConversation belongs to the exported story band, which must precede an earlier internal declaration." },
      ],
      output: null,
    },
    {
      name: "a const named by an export specifier is in the exported band",
      code: `
        function step() { return "value"; }
        const read = () => "value";
        export { read };
      `,
      errors: [{ messageId: "declarationOutOfStoryBand" }],
      output: null,
    },
    {
      name: "the functionWrappers option names further wrappers",
      options: [{ functionWrappers: ["traced", "Effect.fn"] }],
      code: `
        declare function traced<A>(body: A): A;
        const read = traced(function* () { return "value"; });
        const decode = Effect.fn(function* () { return "value"; });
        function run() { return [read(), decode()]; }
      `,
      errors: [
        { message: "run must precede its direct local callee read in the internal story band." },
        { message: "run must precede its direct local callee decode in the internal story band." },
      ],
      output: null,
    },
  ],
});
