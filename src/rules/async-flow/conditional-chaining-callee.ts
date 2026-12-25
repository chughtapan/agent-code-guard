/**
 * @file Callee analysis for the no-conditional-chaining rule: which module-level binding a call reaches and which of its parameters receives an argument.
 */

import { AST_NODE_TYPES, type TSESLint, type TSESTree } from "@typescript-eslint/utils";
import { absenceAdmittingParameterName } from "./conditional-chaining-parameters.js";

/** A function whose parameters and body the rule can read. */
export type FunctionNode =
  | TSESTree.ArrowFunctionExpression
  | TSESTree.FunctionDeclaration
  | TSESTree.FunctionExpression;

/** A module-level binding reached by a direct call. */
export interface ModuleLevelCallee {
  readonly name: string;
  /** The function behind the binding, when its parameters are visible in this file. */
  readonly implementation: FunctionNode | null;
}

/**
 * Finds the module-level binding a direct identifier call reaches.
 * @param sourceCode The source being linted.
 * @param call The call whose callee is looked up.
 * @returns The binding, or `null` when the callee is not a module-level name declared or imported in this file.
 */
export function moduleLevelCallee(
  sourceCode: Readonly<TSESLint.SourceCode>,
  call: TSESTree.CallExpression,
): ModuleLevelCallee | null {
  if (call.optional || call.callee.type !== AST_NODE_TYPES.Identifier) {
    return null;
  }
  const variable = lexicalVariable(sourceCode.getScope(call), call.callee.name);
  if (variable === null || !isModuleLevel(variable)) {
    return null;
  }
  const implementations = variable.defs.map((definition) => definedFunction(definition.node));
  return { name: variable.name, implementation: implementations[0] ?? null };
}

/**
 * Names the callee parameter that receives an argument, when that parameter admits absence.
 * @param implementation The called function.
 * @param call The call passing the argument.
 * @param argument The forwarded argument.
 * @returns The receiving parameter name, or `null` when the position is unknown or the parameter requires a value.
 */
export function receivingParameterName(
  implementation: FunctionNode,
  call: TSESTree.CallExpression,
  argument: TSESTree.Identifier,
): string | null {
  const index = call.arguments.indexOf(argument);
  const leading = call.arguments.slice(0, index);
  if (leading.some((earlier) => earlier.type === AST_NODE_TYPES.SpreadElement)) {
    return null;
  }
  const parameter = implementation.params.filter((declared) => !isThisParameter(declared))[index];
  return parameter === undefined ? null : absenceAdmittingParameterName(parameter);
}

/**
 * Finds the function whose parameter an identifier refers to.
 * @param sourceCode The source being linted.
 * @param identifier The identifier being passed on.
 * @returns The declaring function, or `null` when the identifier is not a parameter.
 */
export function parameterOwner(
  sourceCode: Readonly<TSESLint.SourceCode>,
  identifier: TSESTree.Identifier,
): FunctionNode | null {
  const variable = lexicalVariable(sourceCode.getScope(identifier), identifier.name);
  const owners = (variable?.defs ?? [])
    .filter((definition) => definition.type === "Parameter")
    .map((definition) => definition.node)
    .filter(isFunctionNode);
  return owners[0] ?? null;
}

function isThisParameter(parameter: TSESTree.Parameter): boolean {
  return parameter.type === AST_NODE_TYPES.Identifier && parameter.name === "this";
}

function isFunctionNode(node: TSESTree.Node): node is FunctionNode {
  return node.type === AST_NODE_TYPES.FunctionDeclaration || isFunctionExpression(node);
}

function lexicalVariable(
  initialScope: TSESLint.Scope.Scope,
  name: string,
): TSESLint.Scope.Variable | null {
  for (let scope: TSESLint.Scope.Scope | null = initialScope; scope !== null; scope = scope.upper) {
    const variable = scope.set.get(name);
    if (variable !== undefined) {
      return variable;
    }
  }
  return null;
}

function isModuleLevel(variable: TSESLint.Scope.Variable): boolean {
  const scopeType: string = variable.scope.type;
  return variable.defs.length > 0 && (scopeType === "module" || scopeType === "global");
}

function definedFunction(node: TSESTree.Node): FunctionNode | null {
  if (node.type === AST_NODE_TYPES.FunctionDeclaration) {
    return node;
  }
  if (node.type !== AST_NODE_TYPES.VariableDeclarator || node.init === null) {
    return null;
  }
  return node.parent.kind === "const" ? functionBehind(node.init) : null;
}

// A function expression, or the body handed to `Effect.fn(...)`,
// `Effect.fnUntraced(...)` or `Effect.fn("name")(...)`, which keep its parameters.
function functionBehind(init: TSESTree.Expression): FunctionNode | null {
  if (isFunctionExpression(init)) {
    return init;
  }
  if (init.type !== AST_NODE_TYPES.CallExpression || !isEffectFunctionWrapper(init.callee)) {
    return null;
  }
  const body = init.arguments[0];
  return body !== undefined && isFunctionExpression(body) ? body : null;
}

function isFunctionExpression(
  node: TSESTree.Node,
): node is TSESTree.ArrowFunctionExpression | TSESTree.FunctionExpression {
  return (
    node.type === AST_NODE_TYPES.ArrowFunctionExpression ||
    node.type === AST_NODE_TYPES.FunctionExpression
  );
}

function isEffectFunctionWrapper(callee: TSESTree.Expression): boolean {
  if (callee.type === AST_NODE_TYPES.CallExpression) {
    return effectMemberName(callee.callee) === "fn";
  }
  const name = effectMemberName(callee);
  return name === "fn" || name === "fnUntraced";
}

function effectMemberName(node: TSESTree.Expression): string | null {
  if (node.type !== AST_NODE_TYPES.MemberExpression || node.computed) {
    return null;
  }
  if (node.object.type !== AST_NODE_TYPES.Identifier || node.object.name !== "Effect") {
    return null;
  }
  return node.property.type === AST_NODE_TYPES.Identifier ? node.property.name : null;
}
