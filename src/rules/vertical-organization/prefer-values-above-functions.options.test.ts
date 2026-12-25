/**
 * @file Covers what prefer-values-above-functions counts as a function, a
 * program or a value, and the effect of each option on that.
 */

import { preferValuesAboveFunctions as rule } from "./prefer-values-above-functions.js";
import { stepdownRuleTester } from "./test-support/stepdown.js";

const ruleTester = stepdownRuleTester();

ruleTester.run("prefer-values-above-functions: functions, programs and values", rule, {
  valid: [],
  invalid: [
    {
      name: "data that only contains functions or programs is a value",
      code: `
        export function check(input: unknown) { return [Positive, HANDLERS, tools, ready, empty, named]; }
        const Positive = Schema.Number.pipe(Schema.filter((value) => value > 0));
        const HANDLERS = { open: () => Effect.sync(() => "open") };
        const tools = [tool("read", () => Effect.succeed("read"))];
        const ready = Effect.succeed(1);
        const empty = Effect.sync;
        const named = Effect.promise(fetchSettings);
      `,
      errors: [
        belowFunction("Positive", "check"),
        belowFunction("HANDLERS", "check"),
        belowFunction("tools", "check"),
        belowFunction("ready", "check"),
        belowFunction("empty", "check"),
        belowFunction("named", "check"),
      ],
    },
    {
      name: "a let bound to a program, and a program constructor that is not configured",
      code: `
        export function start() { return [current, program]; }
        let current = Effect.sync(() => 1);
        const program = Effect.gen(function* () { return 1; });
      `,
      options: [{ programConstructors: ["Effect.sync"] }],
      errors: [belowFunction("current", "start"), belowFunction("program", "start")],
    },
    {
      name: "a value below a program is below a function",
      code: `
        const program = Effect.gen(function* () { return LIMIT; });
        const LIMIT = 3;
      `,
      errors: [belowFunction("LIMIT", "program")],
    },
    {
      name: "functionWrappers names a wrapper whose result is a function",
      code: `
        const capped = traced(() => LIMIT);
        const LIMIT = 3;
      `,
      options: [{ functionWrappers: ["traced"] }],
      errors: [belowFunction("LIMIT", "capped")],
    },
    {
      name: "functionWrappers replaces the default wrappers, so Effect.fn builds a value",
      code: `
        function run() { return helper(); }
        const helper = Effect.fn(function* () { return 1; });
      `,
      options: [{ functionWrappers: ["traced"] }],
      errors: [belowFunction("helper", "run")],
    },
    {
      name: "lazyBodies true is the default: what a wrapped generator calls does not hold a value",
      code: `
        function start() { return Effect.fn(function* () { return read(); }); }
        const read = () => "value";
        export const started = start();
      `,
      options: [{ lazyBodies: true }],
      errors: [belowFunction("started", "start")],
    },
  ],
});

function belowFunction(name: string, above: string) {
  return { messageId: "valueBelowFunction" as const, data: { name, above } };
}
