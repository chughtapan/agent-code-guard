/**
 * @file Verifies that the preset's `@typescript-eslint/no-use-before-define`
 * entry reports the reads before a definition that the vertical-organization
 * rules cannot, and none of the orders those rules ask for.
 */

import * as tsParser from "@typescript-eslint/parser";
import { TSESLint } from "@typescript-eslint/utils";
import { describe, expect, it } from "vitest";
import { plugin } from "../../index.js";

const RULE_ID = "@typescript-eslint/no-use-before-define";

const LINT_CONFIG: TSESLint.FlatConfig.Config = {
  files: ["**/*.ts"],
  languageOptions: { parser: tsParser, parserOptions: { ecmaVersion: 2024, sourceType: "module" } },
  plugins: { "@typescript-eslint": plugin.configs.strict.plugins["@typescript-eslint"] },
  rules: { [RULE_ID]: plugin.configs.strict.rules[RULE_ID] },
};

describe("the preset entry for no-use-before-define", () => {
  it.each([
    { name: "a value read in the scope that declares it", source: "export const double = LIMIT * 2;\nconst LIMIT = 3;", used: "LIMIT" },
    { name: "an enum read by a function above it", source: "export function high() { return Level.High; }\nenum Level { Low, High }", used: "Level" },
    { name: "an enum read by a class above it", source: "export class Levels { high() { return Level.High; } }\nenum Level { Low, High }", used: "Level" },
  ])("reports $name", ({ source, used }) => {
    expect(usedBeforeDefined(source)).toEqual([`'${used}' was used before it was defined.`]);
  });

  it.each([
    { name: "a caller above its const callee", source: "export const run = () => helper();\nconst helper = () => 1;" },
    { name: "a function above the value it reads", source: "export function limit() { return LIMIT; }\nconst LIMIT = 3;" },
    { name: "a function above the class it uses", source: "export function fail() { return new SettingsError(); }\nclass SettingsError extends Error {}" },
    { name: "a function above the hoisted function it calls", source: "export function run() { return helper(); }\nfunction helper() { return 1; }" },
    {
      name: "a function above the type and the enum it names as types",
      source: "export function level(input: Input): Level { return input.level; }\ninterface Input { readonly level: Level }\nenum Level { Low, High }",
    },
  ])("accepts $name", ({ source }) => {
    expect(usedBeforeDefined(source)).toEqual([]);
  });
});

function usedBeforeDefined(source: string): readonly string[] {
  return new TSESLint.Linter().verify(source, LINT_CONFIG, { filename: "consumer.ts" }).map((message) => message.message);
}
