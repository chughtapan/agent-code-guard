/**
 * @file Lints, rearranges and executes small modules so tests can compare what
 * prefer-declaration-below-first-use reports with what Node does when a
 * declaration moves.
 */

import * as tsParser from "@typescript-eslint/parser";
import { TSESLint } from "@typescript-eslint/utils";
import { preferDeclarationBelowFirstUse } from "../prefer-declaration-below-first-use.js";
import { runModuleGraph } from "./import-evaluation-order.js";

/** A declaration the rule reported, with the first user it named. */
export interface OrderReport {
  readonly name: string;
  readonly user: string;
}

/**
 * Runs prefer-declaration-below-first-use alone on one module.
 *
 * @param source Module source text.
 * @param options Rule options; the defaults apply when omitted.
 * @returns Each reported declaration and its first user, in report order.
 */
export function declarationOrderReports(
  source: string,
  options: Readonly<Record<string, unknown>> = {},
): readonly OrderReport[] {
  return new TSESLint.Linter().verify(source, lintConfig(options), { filename: "consumer.ts" }).map(reportOf);
}

/**
 * Moves one statement to directly below another.
 *
 * @param statements Top-level statements of a module, in order.
 * @param moved Index of the statement to move.
 * @param below Index of the statement it lands under.
 * @returns The rearranged statements.
 */
export function movedBelow(statements: readonly string[], moved: number, below: number): readonly string[] {
  return statements.flatMap((statement, index) => {
    if (index === moved) {
      return [];
    }
    return index === below ? [statement, statements[moved]] : [statement];
  });
}

/**
 * Evaluates a module built from statements in a real Node process, beside
 * stand-ins for the Effect functions whose laziness the rule relies on.
 *
 * @param statements Top-level statements; one must export `consumerResult`.
 * @returns The trace the module printed.
 */
export function loadStatements(statements: readonly string[]): readonly string[] {
  return runModuleGraph({
    "consumer.mjs": [STAND_IN_IMPORT, ...statements, ""].join("\n"),
    "effect.mjs": EFFECT_STAND_IN_MODULE,
  });
}

function lintConfig(options: Readonly<Record<string, unknown>>): TSESLint.FlatConfig.Config {
  return {
    files: ["**/*.ts"],
    languageOptions: {
      parser: tsParser,
      parserOptions: { ecmaVersion: 2024, sourceType: "module" },
    },
    plugins: {
      "agent-code-guard": { rules: { "prefer-declaration-below-first-use": preferDeclarationBelowFirstUse } },
    },
    rules: { "agent-code-guard/prefer-declaration-below-first-use": ["error", options] },
  };
}

function reportOf(message: TSESLint.Linter.LintMessage): OrderReport {
  const match = REPORT_MESSAGE.exec(message.message);
  if (match === null) {
    throw new TypeError(`Unexpected lint message: ${message.message}`);
  }
  return { name: match[1], user: match[2] };
}

const REPORT_MESSAGE = /^(\w+) is declared above (\w+), the first declaration that uses it\./u;

const STAND_IN_IMPORT = 'import { Context, Data, Effect, Layer, Schema, traced } from "./effect.mjs";';

/**
 * Source of stand-ins for the `effect` functions the fixtures call. They keep
 * the one property the rule depends on: `Effect.gen`, and `Effect.fn` given a
 * generator, return before the body runs, and `Effect.fn` given a plain
 * function runs it when the result is called.
 */
export const EFFECT_STAND_IN_SOURCE = [
  "const lazy = (run) => ({ run, *[Symbol.iterator]() { return yield this; } });",
  "const run = (effect) => (effect !== null && typeof effect === 'object' && typeof effect.run === 'function' ? effect.run() : effect);",
  "const drive = (iterator) => {",
  "  let step = iterator.next();",
  "  while (!step.done) {",
  "    step = iterator.next(run(step.value));",
  "  }",
  "  return step.value;",
  "};",
  "const isGenerator = (body) => body.constructor.name === 'GeneratorFunction';",
  "const wrap = (body) => (...args) => (isGenerator(body) ? lazy(() => drive(body(...args))) : body(...args));",
  "const Effect = {",
  "  fn: (first, ...rest) => (typeof first === 'function' ? wrap(first) : (body) => wrap(body)),",
  "  fnUntraced: (body) => wrap(body),",
  "  gen: (body) => lazy(() => drive(body())),",
  "  succeed: (value) => lazy(() => value),",
  "  suspend: (body) => lazy(() => run(body())),",
  "  retry: (policy) => ({ times: policy.times }),",
  "  runSync: run,",
  "};",
].join("\n");

const EFFECT_STAND_IN_MODULE = [
  "/**",
  " * @file Stand-ins for the Effect functions whose evaluation time the fixtures observe.",
  " */",
  "",
  EFFECT_STAND_IN_SOURCE,
  "const Schema = {",
  "  String: { kind: 'string' },",
  "  Struct: (fields) => ({ fields: { ...fields } }),",
  "  decodeUnknown: (schema) => {",
  "    const keys = Object.keys(schema.fields);",
  "    return (input) => keys.every((key) => key in input);",
  "  },",
  "};",
  "const Layer = { effect: (tag, effect) => ({ key: tag.key, build: () => run(effect) }) };",
  "const Context = { Tag: (key) => () => class { static key = key; } };",
  "const Data = { TaggedError: (tag) => class extends Error { _tag = tag; } };",
  "const traced = (body) => (...args) => body(...args);",
  "export { Context, Data, Effect, Layer, Schema, traced };",
  "",
].join("\n");
