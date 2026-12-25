/**
 * @file Lints, rearranges and executes small modules so tests can compare what
 * the declaration graph and prefer-values-above-functions say about a layout
 * with what Node does when a declaration moves.
 */

import * as tsParser from "@typescript-eslint/parser";
import { TSESLint } from "@typescript-eslint/utils";
import { preferValuesAboveFunctions } from "../prefer-values-above-functions.js";
import { runModuleGraph } from "./import-evaluation-order.js";
import { loadOrderProbe } from "./load-order-probe.js";

/** A value the load-order probe reported, with the first user it named. */
export interface OrderReport {
  readonly name: string;
  readonly user: string;
}

/** A value prefer-values-above-functions reported, with the function or class it sits below. */
export interface PlacementReport {
  readonly name: string;
  readonly above: string;
}

const REPORT_MESSAGE = /^(\w+) is (?:a value )?declared (?:above|below)(?: the function)? (\w+)[,.]/u;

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
  "const Layer = { effect: (tag, effect) => ({ key: tag.key, build: () => run(effect) }), succeed: (tag, value) => ({ key: tag.key, build: () => value }) };",
  "const Context = { Tag: (key) => () => class { static key = key; } };",
  "const Data = { TaggedError: (tag) => class extends Error { _tag = tag; } };",
  "const traced = (body) => (...args) => body(...args);",
  "export { Context, Data, Effect, Layer, Schema, traced };",
  "",
].join("\n");

/**
 * Runs the load-order probe alone on one module.
 *
 * @param source Module source text.
 * @param options Graph options; the defaults apply when omitted.
 * @returns Each value the graph leaves free below its first user, in report order.
 */
export function declarationOrderReports(
  source: string,
  options: Readonly<Record<string, unknown>> = {},
): readonly OrderReport[] {
  return namesReported(source, loadOrderProbe, options).map(([name, user]) => ({ name, user }));
}

/**
 * Runs prefer-values-above-functions alone on one module.
 *
 * @param source Module source text.
 * @param options Rule options; the defaults apply when omitted.
 * @returns Each reported value and the declaration it sits below, in report order.
 */
export function valuePlacementReports(
  source: string,
  options: Readonly<Record<string, unknown>> = {},
): readonly PlacementReport[] {
  return namesReported(source, preferValuesAboveFunctions, options).map(([name, above]) => ({ name, above }));
}

/**
 * Moves one statement to directly above another.
 *
 * @param statements Top-level statements of a module, in order.
 * @param moved Index of the statement to move.
 * @param above Index of the statement it lands over.
 * @returns The rearranged statements.
 */
export function movedAbove(statements: readonly string[], moved: number, above: number): readonly string[] {
  return statements.flatMap((statement, index) => {
    if (index === moved) {
      return [];
    }
    return index === above ? [statements[moved], statement] : [statement];
  });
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

// The two declarations each report names, in the order its message names them.
function namesReported(
  source: string,
  rule: TSESLint.LooseRuleDefinition,
  options: Readonly<Record<string, unknown>>,
): ReadonlyArray<readonly [string, string]> {
  const config: TSESLint.FlatConfig.Config = {
    files: ["**/*.ts"],
    languageOptions: {
      parser: tsParser,
      parserOptions: { ecmaVersion: 2024, sourceType: "module" },
    },
    plugins: { "agent-code-guard": { rules: { observed: rule } } },
    rules: { "agent-code-guard/observed": ["error", options] },
  };
  return new TSESLint.Linter().verify(source, config, { filename: "consumer.ts" }).map(namesIn);
}

function namesIn(message: TSESLint.Linter.LintMessage): readonly [string, string] {
  const match = REPORT_MESSAGE.exec(message.message);
  if (match === null) {
    throw new TypeError(`Unexpected lint message: ${message.message}`);
  }
  return [match[1], match[2]];
}
