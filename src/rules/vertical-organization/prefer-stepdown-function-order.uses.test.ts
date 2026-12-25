/**
 * @file Covers what counts as one function using another for stepdown
 * ordering: calls, names passed on as values, and the top-level function a
 * nested use belongs to.
 */

import { AST_NODE_TYPES } from "@typescript-eslint/utils";
import { preferStepdownFunctionOrder as rule } from "./prefer-stepdown-function-order.js";
import { stepdownRuleTester } from "./test-support/stepdown.js";

const ruleTester = stepdownRuleTester();

ruleTester.run("prefer-stepdown-function-order: uses", rule, {
  valid: [
    {
      name: "a function passed by name sits below the function that passes it",
      code: `
        function send(effect: unknown) { return Effect.catchTag(effect, "Changed", unavailable); }
        function unavailable() { return "unavailable"; }
      `,
    },
    {
      name: "a typeof mention is not a use",
      code: `
        const read = () => "value";
        function run(): ReturnType<typeof read> { return "value"; }
      `,
    },
    {
      name: "a typeof mention of a member is not a use",
      code: `
        const read = () => "value";
        function run(): typeof read.name { return "value"; }
      `,
    },
    {
      name: "a type named like a function is not a use",
      code: `
        function Reader() { return "value"; }
        interface Reader { readonly name: string }
        function run(reader: Reader) { return reader.name; }
      `,
    },
    {
      name: "an assignment to a function binding is not a use",
      code: `
        function read() { return "value"; }
        function reset() { read = () => "other"; }
      `,
    },
    {
      name: "a mention at module level is not a use",
      code: `
        const read = () => "value";
        const readers = [read];
        export { readers };
      `,
    },
    {
      name: "an arrow in a module-level value is a second caller",
      code: `
        function helper() { return "value"; }
        const handlers = { run: () => helper() };
        function other() { return [helper(), handlers]; }
      `,
    },
    {
      name: "a function declared in a module-level block is a second caller",
      code: `
        function helper() { return "value"; }
        if (enabled) { function nested() { return helper(); } }
        function other() { return helper(); }
      `,
    },
    {
      name: "a function named by two functions is a shared helper",
      code: `
        const format = (value: string) => value.trim();
        function first(values: string[]) { return values.map(format); }
        function second(value: string) { return format(value); }
      `,
    },
    {
      name: "a name passed in a wrapper's other arguments belongs to the const function",
      code: `
        const run = Effect.fn("run")(function* () { return "value"; }, (effect) => recover(effect));
        function recover(effect: unknown) { return effect; }
      `,
    },
  ],
  invalid: [
    {
      name: "a call in a nested arrow belongs to the top-level function",
      code: `
        function decide() { return "decision"; }
        function send(messages: string[]) { return messages.map(() => decide()); }
      `,
      errors: [{ message: "send must precede its direct local callee decide in the internal story band." }],
      output: null,
    },
    {
      name: "a call in a nested Effect.gen belongs to the top-level function",
      code: `
        const decide = Effect.fn("decide")(function* () { return "decision"; });
        function send() { return Effect.gen(function* () { return yield* decide(); }); }
      `,
      errors: [{ message: "send must precede its direct local callee decide in the internal story band." }],
      output: null,
    },
    {
      name: "a function passed by name above the function that passes it is reported at the name",
      code: `
        function unavailable() { return "unavailable"; }
        function send(effect: unknown) { return Effect.catchTag(effect, "Changed", unavailable); }
      `,
      errors: [{
        message: "send must precede its direct local callee unavailable in the internal story band.",
        line: 3,
        column: 84,
        endLine: 3,
        endColumn: 95,
        type: AST_NODE_TYPES.Identifier,
      }],
      output: null,
    },
    {
      name: "a member call on a function binding names the function",
      code: `
        function read() { return "value"; }
        function run() { return read.call(null); }
      `,
      errors: [{ message: "run must precede its direct local callee read in the internal story band.", type: AST_NODE_TYPES.Identifier }],
      output: null,
    },
    {
      name: "the earliest use is reported whether it is a mention or a call",
      code: `
        const format = (value: string) => value.trim();
        function run(values: string[]) {
          const formatted = values.map(format);
          return format(formatted.join());
        }
      `,
      errors: [{ message: "run must precede its direct local callee format in the internal story band.", line: 4, column: 40 }],
      output: null,
    },
    {
      name: "a function nested in a const function is not a second caller",
      code: `
        function helper() { return "value"; }
        const only = () => [helper(), () => helper(), function () { return helper(); }];
      `,
      errors: [{ message: "only must precede its direct local callee helper in the internal story band.", column: 29 }],
      output: null,
    },
  ],
});
