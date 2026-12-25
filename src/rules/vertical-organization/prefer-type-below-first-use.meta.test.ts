/**
 * @file Verifies the public metadata, message and option schema of prefer-type-below-first-use.
 */

import { expect, test, vi } from "vitest";

test("the rule exposes its exact public metadata", async () => {
  const rule = await freshRule();
  expect(rule.name).toBe("prefer-type-below-first-use");
  expect(rule.meta).toMatchObject({
    type: "suggestion",
    docs: {
      description: "Keep an internal type or interface below the first declaration that uses it, or directly above it.",
      url: "https://github.com/chughtapan/safer-by-default/blob/main/PRINCIPLES.md#5-discipline-over-capability",
    },
    messages: {
      typeAboveFirstUse:
        "{{name}} is declared above {{user}}, the first declaration that uses it, with other declarations between them. Move it below {{user}}, or directly above it.",
    },
    fixable: undefined,
    hasSuggestions: false,
  });
});

test("the rule accepts exactly its one option", async () => {
  const rule = await freshRule();
  expect(rule.meta.schema).toEqual([
    {
      type: "object",
      properties: { exported: { type: "string", enum: ["exempt", "check"] } },
      additionalProperties: false,
    },
  ]);
});

async function freshRule() {
  vi.resetModules();
  const { preferTypeBelowFirstUse } = await import("./prefer-type-below-first-use.js");
  return preferTypeBelowFirstUse;
}
