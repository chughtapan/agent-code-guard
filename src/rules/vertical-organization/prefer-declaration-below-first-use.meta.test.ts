/**
 * @file Verifies the public metadata, message and option schema of prefer-declaration-below-first-use.
 */

import { expect, test, vi } from "vitest";

test("the rule exposes its exact public metadata", async () => {
  const rule = await freshRule();
  expect(rule.name).toBe("prefer-declaration-below-first-use");
  expect(rule.meta).toMatchObject({
    type: "suggestion",
    docs: {
      description: "Keep an internal constant, class or type below the first declaration that uses it, unless module evaluation order needs it above.",
      url: "https://github.com/chughtapan/safer-by-default/blob/main/PRINCIPLES.md#5-discipline-over-capability",
    },
    messages: {
      declarationAboveFirstUse: "{{name}} is declared above {{user}}, the first declaration that uses it. Move it below {{user}}.",
    },
    fixable: undefined,
    hasSuggestions: false,
  });
});

test("the rule accepts exactly its four options", async () => {
  const rule = await freshRule();
  expect(rule.meta.schema).toEqual([
    {
      type: "object",
      properties: {
        functionWrappers: { type: "array", items: { type: "string", minLength: 1 }, uniqueItems: true },
        deferredCallbacks: { type: "array", items: { type: "string", minLength: 1 }, uniqueItems: true },
        lazyBodies: { type: "boolean" },
        exported: { type: "string", enum: ["exempt", "check"] },
      },
      additionalProperties: false,
    },
  ]);
});

async function freshRule() {
  vi.resetModules();
  const { preferDeclarationBelowFirstUse } = await import("./prefer-declaration-below-first-use.js");
  return preferDeclarationBelowFirstUse;
}
