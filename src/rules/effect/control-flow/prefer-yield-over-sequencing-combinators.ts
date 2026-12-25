/**
 * @file Reports Effect combinators whose only job is to run one effect after another.
 */

import { AST_NODE_TYPES, type TSESLint, type TSESTree } from "@typescript-eslint/utils";
import { getStaticMemberExpression } from "../../utils/ast-refinement/index.js";
import { createRule } from "../../utils/create-rule.js";
import { PRINCIPLE_URL } from "../../utils/principles.js";
import { effectModuleMemberName } from "../effect-namespaces.js";

const SEQUENCING_COMBINATORS: ReadonlySet<string> = new Set([
  "flatMap",
  "andThen",
  "zipRight",
  "zipLeft",
  "tap",
  "as",
  "asVoid",
]);

/**
 * Enforces the `prefer-yield-over-sequencing-combinators` Agent Code Guard rule.
 */
export const preferYieldOverSequencingCombinators = createRule({
  name: "prefer-yield-over-sequencing-combinators",
  meta: {
    type: "suggestion",
    docs: {
      description:
        "A combinator that only orders two effects hides the order of the steps in nested calls; `yield*` statements in a generator state it one line per step.",
      url: PRINCIPLE_URL.DISCIPLINE,
    },
    messages: {
      sequencingCombinator:
        "`Effect.{{name}}` only runs one effect after another. Write the steps as `yield*` statements in `Effect.gen` or `Effect.fn`, one per line.",
    },
    schema: [],
    fixable: undefined,
    hasSuggestions: false,
  },
  defaultOptions: [],
  create(context) {
    const { sourceCode } = context;
    return {
      CallExpression(node) {
        for (const reference of sequencingReferences(sourceCode, node)) {
          context.report({
            node: reference.node,
            messageId: "sequencingCombinator",
            data: { name: reference.name },
          });
        }
      },
    };
  },
});

interface SequencingReference {
  readonly node: TSESTree.Node;
  readonly name: string;
}

// A call of the combinator itself, or a `pipe` call that receives the
// combinator uncalled, as in `effect.pipe(Effect.asVoid)`.
function sequencingReferences(
  sourceCode: Readonly<TSESLint.SourceCode>,
  call: TSESTree.CallExpression,
): readonly SequencingReference[] {
  const called = sequencingReference(sourceCode, call.callee);
  if (called !== null) {
    return [called];
  }
  if (!isPipeCall(call)) {
    return [];
  }
  return call.arguments
    .map((argument) => sequencingReference(sourceCode, argument))
    .filter((reference) => reference !== null);
}

function sequencingReference(
  sourceCode: Readonly<TSESLint.SourceCode>,
  node: TSESTree.Node,
): SequencingReference | null {
  const name = effectModuleMemberName(sourceCode, node);
  return name !== null && SEQUENCING_COMBINATORS.has(name) ? { node, name } : null;
}

function isPipeCall(call: TSESTree.CallExpression): boolean {
  if (call.callee.type === AST_NODE_TYPES.Identifier) {
    return call.callee.name === "pipe";
  }
  return getStaticMemberExpression(call.callee)?.property.name === "pipe";
}
