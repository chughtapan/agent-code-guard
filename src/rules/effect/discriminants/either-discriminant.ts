/**
 * @file Requires Effect Either values to be discriminated through supported tags and guards.
 */

import { AST_NODE_TYPES, type TSESTree } from "@typescript-eslint/utils";
import { createRule } from "../../utils/create-rule.js";
import { PRINCIPLE_URL } from "../../utils/principles.js";

const EQUALITY_OPERATORS = new Set(["==", "===", "!=", "!=="]);
const EITHER_GUARDS = new Set(["isLeft", "isRight"]);

function resolveEitherTagLiteral(node: TSESTree.Node | null): boolean {
  return (
    node?.type === AST_NODE_TYPES.Literal &&
    typeof node.value === "string" &&
    EITHER_TAGS.has(node.value)
  );
}

const EITHER_TAGS = new Set(["Left", "Right"]);

function isTagAccess(node: TSESTree.Node): boolean {
  if (node.type === AST_NODE_TYPES.ChainExpression) {
    return isTagAccess(node.expression);
  }
  return (
    node.type === AST_NODE_TYPES.MemberExpression &&
    !node.computed &&
    node.property.type === AST_NODE_TYPES.Identifier &&
    node.property.name === "_tag"
  );
}

/**
 * Enforces the `either-discriminant` Agent Code Guard rule.
 */
export const eitherDiscriminant = createRule({
  name: "either-discriminant",
  meta: {
    type: "problem",
    docs: {
      description:
        "`Either<L, R>` matches must discriminate on the tag, never on truthiness; truthy-checking conflates error with falsy data.",
      url: PRINCIPLE_URL.EXHAUSTIVENESS,
    },
    messages: {
      eitherDiscriminant:
        "Manual Either discriminant — use Either.match(...) instead of isLeft/isRight or `_tag` checks.",
    },
    schema: [],
    fixable: undefined,
    hasSuggestions: false,
  },
  defaultOptions: [],
  create(context) {
    function report(node: TSESTree.Node): void {
      context.report({ node, messageId: "eitherDiscriminant" });
    }

    return {
      CallExpression(node) {
        const callee = node.callee;
        if (callee.type !== AST_NODE_TYPES.MemberExpression || callee.computed) {
          return;
        }
        if (callee.object.type !== AST_NODE_TYPES.Identifier || callee.object.name !== "Either") {
          return;
        }
        if (
          callee.property.type !== AST_NODE_TYPES.Identifier ||
          !EITHER_GUARDS.has(callee.property.name)
        ) {
          return;
        }
        report(node);
      },
      BinaryExpression(node) {
        if (!EQUALITY_OPERATORS.has(node.operator)) {
          return;
        }
        const leftIsTag = isTagAccess(node.left);
        const rightIsTag = isTagAccess(node.right);
        if (leftIsTag === rightIsTag) {
          return;
        }
        if (!resolveEitherTagLiteral(leftIsTag ? node.right : node.left)) {
          return;
        }
        report(node);
      },
      SwitchStatement(node) {
        if (!isTagAccess(node.discriminant)) {
          return;
        }
        if (!node.cases.some((caseNode) => resolveEitherTagLiteral(caseNode.test))) {
          return;
        }
        report(node);
      },
    };
  },
});
