/**
 * @file Covers how prefer-declaration-below-first-use resolves names, users
 * and wrapper shapes before it reports a declaration.
 */

import { preferDeclarationBelowFirstUse as rule } from "./prefer-declaration-below-first-use.js";
import { stepdownRuleTester } from "./test-support/stepdown.js";

const ruleTester = stepdownRuleTester();

ruleTester.run("prefer-declaration-below-first-use: resolution", rule, {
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
      name: "a declared value takes its first user of any kind",
      code: `
        declare const VERSION: string;
        export type Version = typeof VERSION;
        export function version() { return VERSION; }
      `,
      errors: [above("VERSION", "Version")],
    },
    {
      name: "a type named only by overload signatures is used by their implementation",
      code: `
        interface Parsed { readonly text: string }
        function parse(input: string): Parsed;
        function parse(input: number): Parsed;
        function parse(input: number | string) { return { text: String(input) }; }
        export function run() { return parse(1); }
      `,
      errors: [above("Parsed", "parse")],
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
  return { messageId: "declarationAboveFirstUse" as const, data: { name, user } };
}
