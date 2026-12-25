/**
 * @file Defines shared AST records connecting ordered implementations,
 * containers, and resolved local call edges.
 */

import type { TSESTree } from "@typescript-eslint/utils";

/** Function nodes that can own stepdown call edges. */
export type FunctionImplementation =
  | TSESTree.ArrowFunctionExpression
  | TSESTree.FunctionDeclaration
  | TSESTree.FunctionExpression;
/** AST containers whose implementations form independent ordering stories. */
export type Container = TSESTree.Program | TSESTree.ClassBody;

/** Describes one eligible function, function-valued `const` or method in its declaration-order band. */
export interface Implementation {
  readonly declaration: Declaration;
  /** The function, or the initializer of a `const` bound to a program. */
  readonly function: FunctionImplementation | TSESTree.Expression;
  readonly container: Container;
  readonly band: number;
  readonly bandName: string;
  readonly index: number;
  readonly label: string;
  readonly callableName: string | null;
  readonly isStatic: boolean;
}

type Declaration = TSESTree.FunctionDeclaration | TSESTree.MethodDefinition | TSESTree.VariableDeclarator;

/** Connects a local caller to its resolved callee at the first place that calls or names it. */
export interface Edge {
  readonly caller: Implementation;
  readonly callee: Implementation;
  readonly call: TSESTree.Node;
}

/**
 * An edge that breaks component order. `cycleBlocker` names the cycle member
 * that follows the callee when the caller alone already precedes it, so the
 * diagnostic can state the constraint that is actually violated.
 */
export interface Violation {
  readonly edge: Edge;
  readonly cycleBlocker: Implementation | null;
}
