/**
 * @file Validates that combinators which only order two effects are reported through any import of the Effect module, and that policy combinators and unrelated objects are not.
 */

import * as tsParser from "@typescript-eslint/parser";
import { RuleTester } from "@typescript-eslint/rule-tester";
import * as fc from "fast-check";
import { afterAll, describe, expect, it } from "vitest";
import { lintRule } from "../../test-support/property-lint.js";
import { preferYieldOverSequencingCombinators as rule } from "./prefer-yield-over-sequencing-combinators.js";

RuleTester.afterAll = afterAll;
RuleTester.it = it;
RuleTester.itOnly = it.only;
RuleTester.describe = describe;

const ruleTester = new RuleTester({
  languageOptions: {
    parser: tsParser,
    parserOptions: { ecmaVersion: 2022, sourceType: "module" },
  },
});

const RULE_ID = "agent-code-guard/prefer-yield-over-sequencing-combinators";
const SEQUENCING_NAMES = ["flatMap", "andThen", "zipRight", "zipLeft", "tap", "as"] as const;
// prettier-ignore
const POLICY_NAMES = [
  "map", "mapError", "retry", "timeout", "catchTag", "catchTags", "catchAll", "orDie",
  "withSpan", "tapError", "tapErrorCause", "ensuring", "provide", "scoped", "interruptible", "repeat",
] as const;

ruleTester.run("prefer-yield-over-sequencing-combinators", rule, {
  valid: [
    {
      // social-harness src/main.ts after the rewrite.
      code: `
        import { Console, Effect } from "effect";
        const exitUnsuccessfully = Effect.fnUntraced(function* (line: string) {
          yield* Console.error(line);
          process.exitCode = 1;
        });
      `,
    },
    {
      code: `
        import { Effect } from "effect";
        const run = Effect.gen(function* () {
          const files = yield* readDirectory(directory);
          return yield* compileNorms(files);
        }).pipe(
          Effect.map((norms) => norms.length),
          Effect.mapError((reason) => settingsError(reason)),
          Effect.retry({ times: 3 }),
          Effect.timeout("10 seconds"),
          Effect.catchTag("Missing", () => Effect.succeed(0)),
          Effect.tapError((error) => Effect.logError(error)),
          Effect.orDie,
          Effect.withSpan("run"),
        );
      `,
    },
    {
      code: `
        import { Layer, Option, Stream } from "effect";
        const found = Option.flatMap(first, lookup);
        const traced = stream.pipe(Stream.tap(record));
        const layer = Layer.flatMap(base, build);
      `,
    },
    {
      // An object named Effect that no import of the effect package binds.
      code: `
        const Effect = { flatMap: (value: number, step: (n: number) => number) => step(value) };
        const next = Effect.flatMap(1, (n) => n + 1);
      `,
    },
    {
      code: `
        import { Effect } from "./my-effects.js";
        const next = Effect.flatMap(first, second);
      `,
    },
    {
      code: "const next = Effect.flatMap(first, second);",
    },
    {
      // A parameter shadows the import.
      code: `
        import { Effect } from "effect";
        function apply(Effect: { tap: (value: number) => number }) {
          return Effect.tap(1);
        }
      `,
    },
    {
      code: `
        import { flatMap } from "effect/Option";
        import { tap } from "./observe.js";
        const found = flatMap(first, lookup);
        tap(found);
      `,
    },
    {
      // Only a pipe call sequences a combinator that is passed uncalled.
      code: `
        import { Effect } from "effect";
        const combinators = [Effect.flatMap];
        register(Effect.flatMap);
      `,
    },
    {
      // social-harness tests/integration/server-fixture.ts: asVoid discards a value, as map changes one.
      code: `
        import { Effect, Fiber } from "effect";
        const stop = () => Effect.runPromise(Effect.asVoid(Fiber.interrupt(fiber)));
        const stopPiped = () => Effect.runPromise(Fiber.interrupt(fiber).pipe(Effect.asVoid));
      `,
    },
  ],
  invalid: [
    {
      // social-harness src/main.ts before the rewrite.
      code: `
        import { Console, Effect } from "effect";
        function exitUnsuccessfully(line: string) {
          return Console.error(line).pipe(
            Effect.andThen(
              Effect.sync(() => {
                process.exitCode = 1;
              }),
            ),
          );
        }
      `,
      errors: [{ messageId: "sequencingCombinator", data: { name: "andThen" } }],
    },
    {
      // social-harness src/main.ts before the rewrite: the two mapError steps stay unreported.
      code: `
        import { Effect } from "effect";
        const normsIn = Effect.fn("normsIn")(function* (directory: string) {
          const filesystem = yield* FileSystem.FileSystem;
          return yield* filesystem.readDirectory(directory).pipe(
            Effect.flatMap((files) =>
              Effect.forEach(files, (file) => filesystem.readFileString(file), { concurrency: 1 }),
            ),
            Effect.mapError(({ message }) => message),
            Effect.flatMap(compileNorms),
            Effect.mapError((reason) => settingsError(reason)),
          );
        });
      `,
      errors: [
        { messageId: "sequencingCombinator", data: { name: "flatMap" }, line: 6 },
        { messageId: "sequencingCombinator", data: { name: "flatMap" }, line: 10 },
      ],
    },
    {
      // social-harness tests/integration/server-fixture.ts.
      code: `
        import { Effect } from "effect";
        const signInAs = (owner: string) =>
          Effect.flatMap(bearer(owner), (presented) => signIn(endpoint, presented));
      `,
      errors: [{ messageId: "sequencingCombinator", data: { name: "flatMap" } }],
    },
    {
      // A combinator passed to a pipe uncalled.
      code: `
        import { Effect, pipe } from "effect";
        const next = pipe(first, Effect.flatMap);
      `,
      errors: [{ messageId: "sequencingCombinator", data: { name: "flatMap" } }],
    },
    {
      code: `
        import { Effect } from "effect";
        const rows = appended.pipe(
          Effect.zipRight(Effect.sleep("100 millis")),
          Effect.zipLeft(Effect.log("read")),
          Effect.tap((found) => Effect.log(found)),
          Effect.as(true),
          Effect.timeout("10 seconds"),
        );
      `,
      errors: [
        { messageId: "sequencingCombinator", data: { name: "zipRight" } },
        { messageId: "sequencingCombinator", data: { name: "zipLeft" } },
        { messageId: "sequencingCombinator", data: { name: "tap" } },
        { messageId: "sequencingCombinator", data: { name: "as" } },
      ],
    },
    {
      code: `
        import { Effect as E } from "effect";
        const next = E.flatMap(first, second);
      `,
      errors: [{ messageId: "sequencingCombinator", data: { name: "flatMap" } }],
    },
    {
      code: `
        import * as Effect from "effect/Effect";
        const next = first.pipe(Effect.andThen(second));
      `,
      errors: [{ messageId: "sequencingCombinator", data: { name: "andThen" } }],
    },
    {
      code: `
        import * as T from "effect/Effect";
        const next = T.zipRight(first, second);
      `,
      errors: [{ messageId: "sequencingCombinator", data: { name: "zipRight" } }],
    },
    {
      code: `
        import * as fx from "effect";
        const next = fx.Effect.tap(first, record);
      `,
      errors: [{ messageId: "sequencingCombinator", data: { name: "tap" } }],
    },
    {
      code: `
        import { flatMap, asVoid as discard } from "effect/Effect";
        const next = flatMap(first, second);
        const done = discard(next);
      `,
      errors: [{ messageId: "sequencingCombinator", data: { name: "flatMap" } }],
    },
    {
      code: `
        import { Effect, pipe } from "effect";
        const next = pipe(first, Effect.flatMap(second), Effect.asVoid);
      `,
      errors: [{ messageId: "sequencingCombinator", data: { name: "flatMap" } }],
    },
    {
      // The rule applies to test files as well.
      filename: "src/server.spec.ts",
      code: `
        import { Effect } from "effect";
        const rows = appended.pipe(Effect.zipRight(appended));
      `,
      errors: [{ messageId: "sequencingCombinator", data: { name: "zipRight" } }],
    },
  ],
});

const IMPORT_FORMS = [
  { header: 'import { Effect } from "effect";', namespace: "Effect" },
  { header: 'import { Effect as E } from "effect";', namespace: "E" },
  { header: 'import * as Effect from "effect/Effect";', namespace: "Effect" },
  { header: 'import * as fx from "effect";', namespace: "fx.Effect" },
] as const;

const CALL_FORMS = [
  (member: string) => `const next = ${member}(first, second);`,
  (member: string) => `const next = first.pipe(${member}(second));`,
  (member: string) => `const next = first.pipe(${member});`,
] as const;

const sourceOf = (header: string, statement: string): string => `${header}\n${statement}`;

describe("property: sequencing combinators", () => {
  it("every sequencing combinator is reported once through every import form", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...SEQUENCING_NAMES),
        fc.constantFrom(...IMPORT_FORMS),
        fc.constantFrom(...CALL_FORMS),
        (name, { header, namespace }, form) => {
          const code = sourceOf(header, form(`${namespace}.${name}`));
          expect(lintRule(code, RULE_ID)).toHaveLength(1);
        },
      ),
      { numRuns: 120 },
    );
  });

  it("policy combinators and Effect.map stay clean", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...POLICY_NAMES),
        fc.constantFrom(...IMPORT_FORMS),
        fc.constantFrom(...CALL_FORMS),
        (name, { header, namespace }, form) => {
          const code = sourceOf(header, form(`${namespace}.${name}`));
          expect(lintRule(code, RULE_ID)).toHaveLength(0);
        },
      ),
      { numRuns: 120 },
    );
  });

  it("a sequencing name on an object that is not the Effect module stays clean", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...SEQUENCING_NAMES),
        fc.constantFrom(
          "",
          "const Effect = makeEffects();",
          'import { Effect } from "./effects.js";',
          'import { Option as Effect } from "effect";',
          'import * as Effect from "effect/Stream";',
        ),
        fc.constantFrom(...CALL_FORMS),
        (name, header, form) => {
          const code = sourceOf(header, form(`Effect.${name}`));
          expect(lintRule(code, RULE_ID)).toHaveLength(0);
        },
      ),
      { numRuns: 120 },
    );
  });
});
