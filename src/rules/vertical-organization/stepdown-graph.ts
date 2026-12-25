/**
 * @file Turns the uses of top-level functions and `this`-method calls into
 * same-container edges, and records the other functions that use a top-level
 * function, before retaining narrative-order violations.
 */

import { AST_NODE_TYPES, type TSESLint, type TSESTree } from "@typescript-eslint/utils";
import type { Container, Edge, FunctionImplementation, Implementation, Violation } from "./stepdown-model.js";
import { cycleMembership, violatingEdges } from "./stepdown-scc.js";
import { collectTopLevelUses, isFunctionBoundary, type TopLevelUse } from "./stepdown-uses.js";

/**
 * Collects the local call edges whose declaration order violates the
 * caller-before-callee narrative, and the top-level functions that a function
 * earlier in the file uses.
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
    edges: new Map<string, Edge>(),
    outsideCallers: new Map<Implementation, Set<object>>(),
    earlierUses: [],
  };
  for (const use of collectTopLevelUses(implementations, sourceCode)) {
    collectTopLevelUse(use, collection);
  }
  const classTargets = uniqueClassImplementations(implementations);
  for (const call of calls) {
    collectClassCall(call, byFunction, classTargets, collection.edges);
  }
  const edges = [...collection.edges.values()];
  return {
    violations: violatingEdges(edges, collection.outsideCallers),
    belowCaller: calleesBelowCaller(collection.earlierUses, edges),
  };
}

/** Ordering facts the rule reports from one file's local calls. */
export interface CallOrder {
  /** Call edges whose declaration order breaks the caller-before-callee narrative. */
  readonly violations: readonly Violation[];
  /** Top-level functions that sit below a function that uses them. */
  readonly belowCaller: ReadonlySet<Implementation>;
}

interface EdgeCollection {
  readonly edges: Map<string, Edge>;
  readonly outsideCallers: Map<Implementation, Set<object>>;
  readonly earlierUses: TopLevelUse[];
}

// A use inside a top-level function is that function's edge. Any other function
// that uses the callee counts toward the callers that make it a shared helper.
function collectTopLevelUse(use: TopLevelUse, collection: EdgeCollection): void {
  const { callee, caller, node } = use;
  // Stryker disable next-line EqualityOperator: Equivalent mutant. A use never starts at the
  // first character of the declaration it names, so the two offsets are never equal.
  if (node.range[0] < callee.declaration.range[0]) {
    collection.earlierUses.push(use);
  }
  if (caller !== null) {
    rememberEarliestEdge(collection.edges, { caller, callee, call: node });
    return;
  }
  const callers = collection.outsideCallers.get(callee) ?? new Set<object>();
  collection.outsideCallers.set(callee, callers.add(use.user));
}

function rememberEarliestEdge(edges: Map<string, Edge>, edge: Edge): void {
  const key = `${edge.caller.declaration.range[0]}:${edge.callee.declaration.range[0]}`;
  if (!edges.has(key)) {
    edges.set(key, edge);
  }
}

function calleesBelowCaller(
  earlierUses: readonly TopLevelUse[],
  edges: readonly Edge[],
): ReadonlySet<Implementation> {
  const inOneCycle = cycleMembership(edges);
  return new Set(earlierUses.flatMap(({ caller, callee }) =>
    caller !== null && inOneCycle(caller, callee) ? [] : [callee]
  ));
}

function collectClassCall(
  call: TSESTree.CallExpression,
  byFunction: WeakMap<FunctionImplementation, Implementation>,
  targets: ReadonlyMap<Container, ReadonlyMap<string, Implementation>>,
  edges: Map<string, Edge>,
): void {
  const caller = ownerOfCall(call, byFunction);
  const callee = caller === null ? null : classCallee(call, caller, targets);
  if (caller !== null && callee !== null) {
    rememberEarliestEdge(edges, { caller, callee, call });
  }
}

function ownerOfCall(
  call: TSESTree.CallExpression,
  byFunction: WeakMap<FunctionImplementation, Implementation>,
): Implementation | null {
  for (let current: TSESTree.Node | null | undefined = call.parent; current != null; current = current.parent) {
    if (isFunctionBoundary(current)) {
      return byFunction.get(current) ?? null;
    }
  }
  return null;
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

function uniqueTargets(
  targets: ReadonlyMap<string, readonly Implementation[]>,
): ReadonlyMap<string, Implementation> {
  return new Map(
    [...targets].flatMap(([key, candidates]) => candidates.length === 1 ? [[key, candidates[0]] as const] : []),
  );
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
