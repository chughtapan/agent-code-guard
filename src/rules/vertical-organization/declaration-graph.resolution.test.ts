/**
 * @file Covers how the declaration graph resolves names, users and wrapper
 * shapes.
 */

import { loadOrderProbe as rule } from "./test-support/load-order-probe.js";
import { stepdownRuleTester } from "./test-support/stepdown.js";

const ruleTester = stepdownRuleTester();

ruleTester.run("declaration graph: resolution", rule, {
  valid: [],
  invalid: [
    {
      name: "the first user is the earliest in the file, whatever order references resolve in",
      code: `
        const FIRST = 1;
        const SECOND = 2;
        export function early() { return SECOND; }
        export function late() { return FIRST + SECOND; }
      `,
      errors: [above("FIRST", "late"), above("SECOND", "early")],
    },
    {
      name: "a re-export of another module's binding does not export a local of that name",
      code: `
        const helper = 1;
        export { helper } from "./other.js";
        export function run() { return helper; }
      `,
      errors: [above("helper", "run")],
    },
    {
      name: "a name that only contains run does not run an effect",
      code: `
        const LIMIT = 3;
        export const dryRun = Effect.gen(function* () { return LIMIT; });
        const OTHER = 4;
        export const runner = Effect.gen(function* () { return OTHER; });
      `,
      errors: [above("LIMIT", "dryRun"), above("OTHER", "runner")],
    },
    {
      name: "a user that binds several names is named by all of them",
      code: `
        const LIMIT = 3;
        export const { first, second } = Effect.gen(function* () { return LIMIT; });
      `,
      errors: [above("LIMIT", "first, second")],
    },
    {
      name: "a wrapper call without a function is a value",
      code: `
        const helper = Effect.fn();
        const named = Effect.fn("named");
        export function run() { return [helper, named]; }
      `,
      errors: [above("helper", "run"), above("named", "run")],
    },
    {
      name: "a wrapped function behind satisfies or an angle-bracket assertion",
      code: `
        const LIMIT = 3;
        export const first = Effect.fn(function* () { return LIMIT; } satisfies Body);
        const OTHER = 4;
        export const second = Effect.fn(<Body>function* () { return OTHER; });
      `,
      errors: [above("LIMIT", "first"), above("OTHER", "second")],
    },
    {
      name: "the top-level scope of a script",
      code: `
        const LIMIT = 3;
        function limit() { return LIMIT; }
      `,
      languageOptions: { parserOptions: { sourceType: "script" } },
      errors: [above("LIMIT", "limit")],
    },
  ],
});

function above(name: string, user: string) {
  return { messageId: "freeAboveFirstUse" as const, data: { name, user } };
}
