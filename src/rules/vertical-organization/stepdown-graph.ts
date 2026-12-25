/**
 * @file Resolves unshadowed local function and `this`-method calls into
 * same-container edges, and records the other functions that call a top-level
 * function, before retaining narrative-order violations.
 */

import { AST_NODE_TYPES, type TSESLint, type TSESTree } from "@typescript-eslint/utils";
import type { Container, Edge, FunctionImplementation, Implementation, Violation } from "./stepdown-model.js";
import { cycleMembership, violatingEdges } from "./stepdown-scc.js";

type FunctionBoundary = FunctionImplementation | TSESTree.ArrowFunctionExpression;
type OutsideCaller = Implementation | FunctionBoundary;

interface EarlierCall {
  readonly caller: Implementation | null;
  readonly callee: Implementation;
}

interface EdgeCollection {
  readonly byFunction: WeakMap<FunctionImplementation, Implementation>;
  readonly sourceCode: Readonly<TSESLint.SourceCode>;
  readonly topLevelTargets: ReadonlyMap<string, Implementation>;
  readonly classTargets: ReadonlyMap<Container, ReadonlyMap<string, Implementation>>;
  readonly edges: Map<string, Edge>;
  readonly outsideCallers: Map<Implementation, Set<OutsideCaller>>;
  readonly earlierCalls: EarlierCall[];
}

/** Ordering facts the rule reports from one file's local calls. */
export interface CallOrder {
  /** Call edges whose declaration order breaks the caller-before-callee narrative. */
  readonly violations: readonly Violation[];
  /** Top-level functions that sit below a function that calls them. */
  readonly belowCaller: ReadonlySet<Implementation>;
}

/**
 * Collects the local call edges whose declaration order violates the
 * caller-before-callee narrative, and the top-level functions that a function
 * earlier in the file calls.
 *
 * @param calls Calls found in the source file.
 * @param implementations Eligible function and method implementations.
 * @param byFunction Implementation lookup by function node.
 * @param sourceCode ESLint source and scope model.
 * @returns Component-order violations and the callees declared below a caller.
 */
export function collectCallOrder(
  calls: readonly TSESTree.CallExpression[],
  implementations: readonly Implementation[],
  byFunction: WeakMap<FunctionImplementation, Implementation>,
  sourceCode: Readonly<TSESLint.SourceCode>,
): CallOrder {
  const collection: EdgeCollection = {
    byFunction,
    sourceCode,
    topLevelTargets: uniqueTopLevelImplementations(implementations),
    classTargets: uniqueClassImplementations(implementations),
    edges: new Map<string, Edge>(),
    outsideCallers: new Map<Implementation, Set<OutsideCaller>>(),
    earlierCalls: [],
  };
  for (const call of calls) {
    collectCall(call, collection);
  }
  const edges = [...collection.edges.values()];
  return {
    violations: violatingEdges(edges, collection.outsideCallers),
    belowCaller: calleesBelowCaller(collection.earlierCalls, edges),
  };
}

function calleesBelowCaller(
  earlierCalls: readonly EarlierCall[],
  edges: readonly Edge[],
): ReadonlySet<Implementation> {
  const inOneCycle = cycleMembership(edges);
  return new Set(earlierCalls.flatMap(({ caller, callee }) =>
    caller !== null && inOneCycle(caller, callee) ? [] : [callee]
  ));
}

function collectCall(
  call: TSESTree.CallExpression,
  collection: EdgeCollection,
): void {
  const caller = ownerOfCall(call, collection.byFunction);
  const topLevel = topLevelCallee(call, collection.topLevelTargets, collection.sourceCode);
  if (topLevel !== null) {
    collectTopLevelCall(call, caller, topLevel, collection);
  }
  if (caller === null) {
    return;
  }
  const callee = topLevel ?? classCallee(call, caller, collection.classTargets);
  if (callee === null || caller.container !== callee.container) {
    return;
  }
  rememberEarliestEdge(collection.edges, { caller, callee, call });
}

function collectTopLevelCall(
  call: TSESTree.CallExpression,
  caller: Implementation | null,
  callee: Implementation,
  collection: EdgeCollection,
): void {
  const outermost = outermostFunction(call);
  if (outermost === null) {
    return;
  }
  // Stryker disable next-line EqualityOperator: Equivalent mutant. A call never starts at the
  // first character of a function declaration, so the two offsets are never equal.
  if (call.range[0] < callee.declaration.range[0]) {
    collection.earlierCalls.push({ caller, callee });
  }
  // A call inside a top-level function belongs to that function, whose own calls are edges.
  const owner = implementationOf(outermost, collection.byFunction);
  if (owner?.container !== callee.container) {
    const callers = collection.outsideCallers.get(callee) ?? new Set<OutsideCaller>();
    collection.outsideCallers.set(callee, callers.add(owner ?? outermost));
  }
}

function outermostFunction(call: TSESTree.CallExpression): FunctionBoundary | null {
  let outermost: FunctionBoundary | null = null;
  for (let current: TSESTree.Node | null | undefined = call.parent; current != null; current = current.parent) {
    if (isFunctionBoundary(current)) {
      outermost = current;
    }
  }
  return outermost;
}

function rememberEarliestEdge(edges: Map<string, Edge>, edge: Edge): void {
  const key = `${edge.caller.declaration.range[0]}:${edge.callee.declaration.range[0]}`;
  if (!edges.has(key)) {
    edges.set(key, edge);
  }
}

function uniqueClassImplementations(
  implementations: readonly Implementation[],
): ReadonlyMap<Container, ReadonlyMap<string, Implementation>> {
  const grouped = groupClassTargets(implementations);
  return new Map([...grouped].map(([container, targets]) => [container, uniqueTargets(targets)]));
}

function groupClassTargets(
  implementations: readonly Implementation[],
): ReadonlyMap<Container, ReadonlyMap<string, readonly Implementation[]>> {
  const grouped = new Map<Container, Map<string, Implementation[]>>();
  for (const implementation of implementations) {
    const targets = grouped.get(implementation.container) ?? new Map<string, Implementation[]>();
    const key = `${implementation.isStatic}:${implementation.callableName}`;
    targets.set(key, [...(targets.get(key) ?? []), implementation]);
    grouped.set(implementation.container, targets);
  }
  return grouped;
}

function uniqueTopLevelImplementations(
  implementations: readonly Implementation[],
): ReadonlyMap<string, Implementation> {
  const grouped = new Map<string, Implementation[]>();
  for (const implementation of implementations) {
    if (implementation.container.type === AST_NODE_TYPES.Program && implementation.callableName !== null) {
      const group = grouped.get(implementation.callableName) ?? [];
      group.push(implementation);
      grouped.set(implementation.callableName, group);
    }
  }
  return uniqueTargets(grouped);
}

function uniqueTargets(
  targets: ReadonlyMap<string, readonly Implementation[]>,
): ReadonlyMap<string, Implementation> {
  return new Map(
    [...targets].flatMap(([key, candidates]) => candidates.length === 1 ? [[key, candidates[0]] as const] : []),
  );
}

function ownerOfCall(
  call: TSESTree.CallExpression,
  byFunction: WeakMap<FunctionImplementation, Implementation>,
): Implementation | null {
  for (let current: TSESTree.Node | null | undefined = call.parent; current != null; current = current.parent) {
    if (isFunctionBoundary(current)) {
      return implementationOf(current, byFunction) ?? null;
    }
  }
  return null;
}

function implementationOf(
  boundary: FunctionBoundary,
  byFunction: WeakMap<FunctionImplementation, Implementation>,
): Implementation | undefined {
  return boundary.type === AST_NODE_TYPES.ArrowFunctionExpression ? undefined : byFunction.get(boundary);
}

function isFunctionBoundary(node: TSESTree.Node): node is FunctionBoundary {
  return node.type === AST_NODE_TYPES.FunctionDeclaration ||
    node.type === AST_NODE_TYPES.FunctionExpression ||
    node.type === AST_NODE_TYPES.ArrowFunctionExpression;
}

function topLevelCallee(
  call: TSESTree.CallExpression,
  targets: ReadonlyMap<string, Implementation>,
  sourceCode: Readonly<TSESLint.SourceCode>,
): Implementation | null {
  if (call.optional || call.callee.type !== AST_NODE_TYPES.Identifier || call.callee.optional) {
    return null;
  }
  const target = targets.get(call.callee.name);
  if (target === undefined) {
    return null;
  }
  const variable = lexicalVariable(sourceCode.getScope(call), call.callee.name);
  return variable?.defs.some((definition) => definition.node === target.declaration) ? target : null;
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

function classCallee(
  call: TSESTree.CallExpression,
  caller: Implementation,
  targets: ReadonlyMap<Container, ReadonlyMap<string, Implementation>>,
): Implementation | null {
  if (call.optional || call.callee.type !== AST_NODE_TYPES.MemberExpression || call.callee.optional) {
    return null;
  }
  const name = directThisMethodName(call.callee);
  if (name === null || caller.container.type !== AST_NODE_TYPES.ClassBody) {
    return null;
  }
  return targets.get(caller.container)?.get(`${caller.isStatic}:${name}`) ?? null;
}

function directThisMethodName(member: TSESTree.MemberExpression): string | null {
  if (member.computed || member.object.type !== AST_NODE_TYPES.ThisExpression) {
    return null;
  }
  if (member.property.type === AST_NODE_TYPES.PrivateIdentifier) {
    return `#${member.property.name}`;
  }
  return member.property.name;
}
