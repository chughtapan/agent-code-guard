/**
 * @file Proves under real Node module evaluation that each callee
 * prefer-stepdown-function-order leaves above its caller fails to load once it
 * moves below, and that each callee it reports still loads below its caller.
 */

import * as tsParser from "@typescript-eslint/parser";
import { TSESLint } from "@typescript-eslint/utils";
import { describe, expect, it } from "vitest";
import { preferStepdownFunctionOrder } from "./prefer-stepdown-function-order.js";
import { loadStatements, movedBelow } from "./test-support/declaration-order.js";

const HELD_FIXTURES: readonly CalleeFixture[] = [
  {
    name: "a const function its caller's wrapper evaluates",
    statements: [
      "const recover = () => 'recovered';",
      "export const run = Effect.fn('run')(function* () { return recover(); }, Effect.retry({ times: recover().length }));",
      "export const consumerResult = String(Effect.runSync(run()));",
    ],
    callee: 0,
    caller: 1,
    result: "recovered",
  },
  {
    name: "a const function an earlier value calls",
    statements: [
      "const format = (value) => value.trim();",
      "const DEFAULT_LABEL = format(' none ');",
      "function label(value) { return value === undefined ? DEFAULT_LABEL : format(value); }",
      "export const consumerResult = label();",
    ],
    callee: 0,
    caller: 2,
    result: "none",
  },
  {
    name: "a const function an exported layer calls through a plain function",
    statements: [
      "const rows = () => ['a', 'b'];",
      "export const table = build();",
      "function build() { return new Set(rows()); }",
      "export const consumerResult = String(table.size);",
    ],
    callee: 0,
    caller: 2,
    result: "2",
  },
];

interface CalleeFixture {
  readonly name: string;
  /** Top-level statements; the last exports `consumerResult`. */
  readonly statements: readonly string[];
  /** Index of the callee's statement. */
  readonly callee: number;
  /** Index of the statement the callee would move below. */
  readonly caller: number;
  readonly result: string;
}

const REPORTED_FIXTURES: readonly CalleeFixture[] = [
  {
    name: "a const arrow above its only caller",
    statements: [
      "const read = () => 'value';",
      "function run() { return read(); }",
      "export const consumerResult = run();",
    ],
    callee: 0,
    caller: 1,
    result: "value",
  },
  {
    name: "a wrapped generator above the wrapped generator that calls it",
    statements: [
      "const read = Effect.fnUntraced(function* () { return 'value'; });",
      "const run = Effect.fn('run')(function* () { return yield* read(); });",
      "export const consumerResult = String(Effect.runSync(run()));",
    ],
    callee: 0,
    caller: 1,
    result: "value",
  },
  {
    name: "a const function a later value calls",
    statements: [
      "const format = (value) => value.trim();",
      "function label(value) { return format(value); }",
      "const DEFAULT_LABEL = format(' none ');",
      "export const consumerResult = label(DEFAULT_LABEL);",
    ],
    callee: 0,
    caller: 1,
    result: "none",
  },
];

describe("callees the rule leaves above their caller", { timeout: 30_000 }, () => {
  it.each(HELD_FIXTURES)("$name: loads as written and is not reported", (fixture) => {
    expect(edgeReports(fixture.statements)).toEqual([]);
    expect(loadStatements(fixture.statements)).toEqual([`result ${fixture.result}`]);
  });

  it.each(HELD_FIXTURES)("$name: throws when moved below its caller", (fixture) => {
    const moved = movedBelow(fixture.statements, fixture.callee, fixture.caller);

    expect(() => loadStatements(moved)).toThrow(/ReferenceError: Cannot access '\w+' before initialization/u);
  });
});

describe("callees the rule reports", { timeout: 30_000 }, () => {
  it.each(REPORTED_FIXTURES)("$name: loads with the same trace once moved below its caller", (fixture) => {
    const moved = movedBelow(fixture.statements, fixture.callee, fixture.caller);

    expect(edgeReports(fixture.statements)).toEqual(["callerMustPrecedeCallee"]);
    expect(loadStatements(fixture.statements)).toEqual([`result ${fixture.result}`]);
    expect(loadStatements(moved)).toEqual([`result ${fixture.result}`]);
    expect(edgeReports(moved)).toEqual([]);
  });
});

function edgeReports(statements: readonly string[]): ReadonlyArray<string | undefined> {
  return new TSESLint.Linter()
    .verify(statements.join("\n"), LINT_CONFIG, { filename: "consumer.ts" })
    .map((message) => message.messageId)
    .filter((messageId) => messageId !== "declarationOutOfStoryBand");
}

const LINT_CONFIG: TSESLint.FlatConfig.Config = {
  files: ["**/*.ts"],
  languageOptions: {
    parser: tsParser,
    parserOptions: { ecmaVersion: 2024, sourceType: "module" },
  },
  plugins: { "agent-code-guard": { rules: { "prefer-stepdown-function-order": preferStepdownFunctionOrder } } },
  rules: { "agent-code-guard/prefer-stepdown-function-order": "error" },
};
