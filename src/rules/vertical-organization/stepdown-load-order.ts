/**
 * @file Answers what module evaluation order demands of a file's function
 * order: which functions have to sit above an export that evaluates them
 * while the module loads, and which callees cannot move below their caller.
 */

import { AST_NODE_TYPES, type TSESTree } from "@typescript-eslint/utils";
import type { DeclarationGraph, Vertex } from "./declaration-model.js";
import type { Implementation } from "./stepdown-model.js";

/**
 * Reads the evaluation-order facts the stepdown rule needs from a file's
 * declaration graph.
 *
 * @param graph Declaration graph of the file.
 * @returns The functions held above the exports that evaluate them and a test for pinned callees.
 */
export function loadOrderOf(graph: DeclarationGraph): LoadOrder {
  const byNode = new Map(graph.vertices.map((vertex) => [vertex.node, vertex]));
  return {
    heldAboveExports: new Set(graph.vertices.flatMap((vertex) => declarationsHeldAbove(vertex, graph))),
    isHeldAbove(callee, caller) {
      const held = byNode.get(callee.declaration);
      const user = byNode.get(caller.declaration);
      return held !== undefined && user !== undefined && !isHoisted(held) && isNeededAtOrAbove(held, user, graph);
    },
  };
}

/** What module evaluation order demands of the functions of one file. */
export interface LoadOrder {
  /** Declarations above an exported declaration that evaluates them when the module loads, `const` functions among them. */
  readonly heldAboveExports: ReadonlySet<TSESTree.Node>;
  /**
   * Tests whether a callee has to stay above a caller.
   *
   * @param callee Function declared above the caller.
   * @param caller Function the callee would move below.
   * @returns Whether a declaration at or above the caller evaluates the callee at load.
   */
  isHeldAbove(callee: Implementation, caller: Implementation): boolean;
}

// Only what has to sit above the export: a `function` declaration is hoisted,
// and a declaration below the export is not evaluated before it.
function declarationsHeldAbove(vertex: Vertex, graph: DeclarationGraph): readonly TSESTree.Node[] {
  if (!vertex.exported) {
    return [];
  }
  return [...graph.loadNeeds(vertex)].flatMap((needed) =>
    !isHoisted(needed) && needed.index < vertex.index ? [needed.node] : []
  );
}

// A `function` declaration is initialized before any statement runs, wherever it sits.
function isHoisted(vertex: Vertex): boolean {
  return vertex.node.type === AST_NODE_TYPES.FunctionDeclaration;
}

function isNeededAtOrAbove(held: Vertex, user: Vertex, graph: DeclarationGraph): boolean {
  return graph.vertices
    .slice(0, user.index + 1)
    .some((evaluated) => graph.loadNeeds(evaluated).has(held));
}
