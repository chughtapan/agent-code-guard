/**
 * @file Finds every place a function calls a top-level function or passes it
 * on by name, and the top-level function or class method each place belongs
 * to.
 */

import { AST_NODE_TYPES, type TSESLint, type TSESTree } from "@typescript-eslint/utils";
import type { FunctionImplementation, Implementation } from "./stepdown-model.js";

/**
 * Collects the uses of each uniquely named top-level function. A use at module
 * level, an optional call, a type-only mention and a shadowed name are not
 * uses.
 *
 * @param implementations Eligible function and method implementations.
 * @param sourceCode ESLint source and scope model.
 * @returns Each use with the function it names and the function it sits in.
 */
export function collectTopLevelUses(
  implementations: readonly Implementation[],
  sourceCode: Readonly<TSESLint.SourceCode>,
): readonly TopLevelUse[] {
  const topLevel = implementations.filter(({ container }) => container.type === AST_NODE_TYPES.Program);
  const owners: Owners = {
    byDeclaration: new Map(topLevel.map((implementation) => [implementation.declaration, implementation])),
    byFunction: new Map(implementations.map((implementation) => [implementation.function, implementation])),
  };
  return [...uniquelyNamed(topLevel).values()]
    .flatMap((callee) => usesOf(callee, owners, sourceCode));
}

/** One call of a top-level function, or one mention of it by name, inside a function. */
export interface TopLevelUse {
  /** The call, or the identifier when the function is passed on by name. */
  readonly node: TSESTree.Node;
  readonly callee: Implementation;
  /** The top-level function whose declaration contains the use, if one does. */
  readonly caller: Implementation | null;
  /** What counts as one caller: that function, or else the class method or outermost function around the use. */
  readonly user: object;
}

interface Owners {
  readonly byDeclaration: ReadonlyMap<TSESTree.Node, Implementation>;
  readonly byFunction: ReadonlyMap<TSESTree.Node, Implementation>;
}

function uniquelyNamed(topLevel: readonly Implementation[]): ReadonlyMap<string, Implementation> {
  const grouped = new Map<string, Implementation[]>();
  for (const implementation of topLevel) {
    if (implementation.callableName !== null) {
      const group = grouped.get(implementation.callableName) ?? [];
      group.push(implementation);
      grouped.set(implementation.callableName, group);
    }
  }
  return new Map(
    [...grouped].flatMap(([key, candidates]) => candidates.length === 1 ? [[key, candidates[0]] as const] : []),
  );
}

// A function declaration also declares its parameters. Their references sit
// inside the function itself, where a use is recursion and orders nothing.
function usesOf(
  callee: Implementation,
  owners: Owners,
  sourceCode: Readonly<TSESLint.SourceCode>,
): readonly TopLevelUse[] {
  return sourceCode.getDeclaredVariables(callee.declaration)
    .flatMap((variable) => variable.references)
    .flatMap((reference) => useAt(reference, callee, owners));
}

function useAt(
  reference: TSESLint.Scope.Reference,
  callee: Implementation,
  owners: Owners,
): readonly TopLevelUse[] {
  const node = usingNode(reference);
  if (node === null) {
    return [];
  }
  const caller = topLevelFunctionAround(node, owners);
  const user = caller ?? outermostFunctionAround(node, owners);
  return user === null ? [] : [{ node, callee, caller, user }];
}

// The whole call when the function is called, the identifier when it is only named.
function usingNode(reference: TSESLint.Scope.Reference): TSESTree.Node | null {
  const { identifier } = reference;
  if (reference.isWrite() || !reference.isValueReference || isTypeQueryOperand(identifier)) {
    return null;
  }
  const { parent } = identifier;
  if (parent.type !== AST_NODE_TYPES.CallExpression || parent.callee !== identifier) {
    return identifier;
  }
  return parent.optional ? null : parent;
}

// `typeof name` and `typeof name.member` in a type are erased.
function isTypeQueryOperand(identifier: TSESTree.Node): boolean {
  let current = identifier.parent;
  while (current?.type === AST_NODE_TYPES.TSQualifiedName) {
    current = current.parent;
  }
  return current?.type === AST_NODE_TYPES.TSTypeQuery;
}

function topLevelFunctionAround(node: TSESTree.Node, owners: Owners): Implementation | null {
  for (let current: TSESTree.Node | null | undefined = node.parent; current != null; current = current.parent) {
    const declared = owners.byDeclaration.get(current);
    if (declared !== undefined) {
      return declared;
    }
  }
  return null;
}

// Outside a top-level function, a use belongs to the outermost function around
// it, which may be a class method. At module level it belongs to nothing.
function outermostFunctionAround(node: TSESTree.Node, owners: Owners): object | null {
  let outermost: FunctionImplementation | null = null;
  for (let current: TSESTree.Node | null | undefined = node.parent; current != null; current = current.parent) {
    if (isFunctionBoundary(current)) {
      outermost = current;
    }
  }
  return outermost === null ? null : owners.byFunction.get(outermost) ?? outermost;
}

/**
 * Tests whether a node is a function of any kind.
 *
 * @param node Node to inspect.
 * @returns Whether the node is a function declaration, function expression or arrow.
 */
export function isFunctionBoundary(node: TSESTree.Node): node is FunctionImplementation {
  return node.type === AST_NODE_TYPES.FunctionDeclaration ||
    node.type === AST_NODE_TYPES.FunctionExpression ||
    node.type === AST_NODE_TYPES.ArrowFunctionExpression;
}
