/**
 * @file Verifies the public metadata, messages and option schema of prefer-values-above-functions.
 */

import { expect, test, vi } from "vitest";

test("the rule exposes its exact public metadata", async () => {
  const rule = await freshRule();
  expect(rule.name).toBe("prefer-values-above-functions");
  expect(rule.meta).toMatchObject({
    type: "suggestion",
    docs: {
      description: "Keep top-level constants, schemas and enums above the first function, unless module evaluation order needs them below a const function or a class.",
      url: "https://github.com/chughtapan/safer-by-default/blob/main/PRINCIPLES.md#5-discipline-over-capability",
    },
    messages: {
      valueBelowFunction: "{{name}} is a value declared below the function {{above}}. Move it above {{above}}, with the values at the top of the file.",
      valueBelowReader: "{{name}} is a value declared below {{above}}, which reads it or a value built from it. Move it above {{above}}.",
    },
    fixable: undefined,
    hasSuggestions: false,
  });
});

test("the rule accepts exactly the four graph options", async () => {
  const rule = await freshRule();
  expect(rule.meta.schema).toEqual([
    {
      type: "object",
      properties: {
        functionWrappers: { type: "array", items: { type: "string", minLength: 1 }, uniqueItems: true },
        deferredCallbacks: { type: "array", items: { type: "string", minLength: 1 }, uniqueItems: true },
        programConstructors: { type: "array", items: { type: "string", minLength: 1 }, uniqueItems: true },
        lazyBodies: { type: "boolean" },
      },
      additionalProperties: false,
    },
  ]);
});

async function freshRule() {
  vi.resetModules();
  const { preferValuesAboveFunctions } = await import("./prefer-values-above-functions.js");
  return preferValuesAboveFunctions;
}
