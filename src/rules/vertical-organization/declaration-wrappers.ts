/**
 * @file Recognizes calls to configured wrappers such as `Effect.fn` by their
 * dotted name, and the expressions handed to them.
 */

import { AST_NODE_TYPES, type TSESTree } from "@typescript-eslint/utils";

/**
 * Tests whether a call invokes a named wrapper, directly as `W(...)` or
 * through the curried form `W(...)(...)`.
 *
 * @param call Call to inspect.
 * @param wrappers Dotted wrapper names, such as `Effect.fn`.
 * @returns Whether the call's callee is one of the wrappers.
 */
export function isWrapperCall(call: TSESTree.CallExpression, wrappers: ReadonlySet<string>): boolean {
  const callee = call.callee.type === AST_NODE_TYPES.CallExpression ? call.callee.callee : call.callee;
  const name = dottedName(callee);
  return name !== null && wrappers.has(name);
}

/**
 * Removes the TypeScript-only wrappers around an expression.
 *
 * @param expression Expression that may carry `as`, `satisfies`, `!` or a type assertion.
 * @returns The expression that is evaluated.
 */
export function withoutTypeWrappers(expression: TSESTree.Node): TSESTree.Node {
  let current = expression;
  while (isTypeWrapper(current)) {
    current = current.expression;
  }
  return current;
}

/**
 * Tests whether a node is a function written as an expression.
 *
 * @param node Node to inspect.
 * @returns Whether the node is an arrow function or a function expression.
 */
export function isFunctionExpression(
  node: TSESTree.Node,
): node is TSESTree.ArrowFunctionExpression | TSESTree.FunctionExpression {
  return node.type === AST_NODE_TYPES.ArrowFunctionExpression || node.type === AST_NODE_TYPES.FunctionExpression;
}

function dottedName(node: TSESTree.Node): string | null {
  if (node.type === AST_NODE_TYPES.Identifier) {
    return node.name;
  }
  if (node.type !== AST_NODE_TYPES.MemberExpression || node.computed) {
    return null;
  }
  const object = dottedName(node.object);
  return object === null ? null : `${object}.${node.property.name}`;
}

function isTypeWrapper(
  node: TSESTree.Node,
): node is
  | TSESTree.TSAsExpression
  | TSESTree.TSNonNullExpression
  | TSESTree.TSSatisfiesExpression
  | TSESTree.TSTypeAssertion {
  return (
    node.type === AST_NODE_TYPES.TSAsExpression ||
    node.type === AST_NODE_TYPES.TSNonNullExpression ||
    node.type === AST_NODE_TYPES.TSSatisfiesExpression ||
    node.type === AST_NODE_TYPES.TSTypeAssertion
  );
}
