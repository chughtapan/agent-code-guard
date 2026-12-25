/**
 * @file Covers the effect of each prefer-declaration-below-first-use option.
 */

import { preferDeclarationBelowFirstUse as rule } from "./prefer-declaration-below-first-use.js";
import { stepdownRuleTester } from "./test-support/stepdown.js";

const ruleTester = stepdownRuleTester();

ruleTester.run("prefer-declaration-below-first-use: options", rule, {
  valid: [
    {
      name: "exported declarations are exempt by default",
      code: `
        export const LIMIT = 3;
        export function limit() { return LIMIT; }
      `,
      options: [{ exported: "exempt" }],
    },
    {
      name: "a const bound to a default wrapper is a function",
      code: `
        const helper = Effect.fn(function* () { return 1; });
        const other = Effect.fnUntraced(function* () { return 2; });
        const named = Effect.fn("named")(function* () { return 3; });
        export function run() { return [helper(), other(), named()]; }
      `,
    },
    {
      name: "a let binding to a function stays a value",
      code: `
        const LIMIT = 3;
        export let limit = () => LIMIT;
      `,
    },
  ],
  invalid: [
    {
      name: "exported check reports exported declarations too",
      code: `
        export const LIMIT = 3;
        export interface Options { readonly limit: number }
        const INTERNAL = 1;
        export function limit(options: Options) { return options.limit + LIMIT + INTERNAL; }
        export { INTERNAL };
      `,
      options: [{ exported: "check" }],
      errors: [above("LIMIT", "limit"), above("Options", "limit"), above("INTERNAL", "limit")],
    },
    {
      name: "functionWrappers names a wrapper whose first argument is the function",
      code: `
        const LIMIT = 3;
        export const capped = traced(() => LIMIT);
        export const named = traced("named")(() => LIMIT);
      `,
      options: [{ functionWrappers: ["traced"] }],
      errors: [above("LIMIT", "capped")],
    },
    {
      name: "functionWrappers replaces the default wrappers",
      code: `
        const helper = Effect.fn(function* () { return 1; });
        export function run() { return helper(); }
      `,
      options: [{ functionWrappers: ["traced"] }],
      errors: [above("helper", "run")],
    },
    {
      name: "deferredCallbacks names a call that keeps its callback for later",
      code: `
        const LIMIT = 3;
        export const program = Effect.suspend(() => Effect.succeed(LIMIT));
      `,
      options: [{ deferredCallbacks: ["Effect.suspend"] }],
      errors: [above("LIMIT", "program")],
    },
    {
      name: "a wrapper name may have several parts",
      code: `
        const LIMIT = 3;
        export const program = fx.Effect.gen(function* () { return LIMIT; });
      `,
      options: [{ deferredCallbacks: ["fx.Effect.gen"] }],
      errors: [above("LIMIT", "program")],
    },
    {
      name: "deferredCallbacks replaces the default callbacks",
      code: `
        const LIMIT = 3;
        const OTHER = 4;
        export const program = Effect.gen(function* () { return LIMIT; });
        export const other = Effect.suspend(() => OTHER);
      `,
      options: [{ deferredCallbacks: ["Effect.suspend"] }],
      errors: [above("OTHER", "other")],
    },
    {
      name: "lazyBodies true is the default",
      code: `
        const DIRECTORY = "/etc/settings";
        const load = Effect.fn(function* () { return yield* readDirectory(); });
        export const settingsLayer = Layer.effect(Settings, load());
        function readDirectory() { return Effect.succeed(DIRECTORY); }
      `,
      options: [{ lazyBodies: true }],
      errors: [above("DIRECTORY", "readDirectory")],
    },
  ],
});

function above(name: string, user: string) {
  return { messageId: "declarationAboveFirstUse" as const, data: { name, user } };
}
