/**
 * @file Builds the reference graph of a file's top-level declarations and
 * answers which of them must already be initialized when another is evaluated
 * at module load.
 */

import type { TSESLint, TSESTree } from "@typescript-eslint/utils";
import type { DeclarationGraph, EdgeKind, GraphOptions, Vertex } from "./declaration-model.js";
import { collectReferences, type ReferenceEdges } from "./declaration-references.js";
import { collectVertices } from "./declaration-vertices.js";

const NO_EDGES: ReadonlyMap<Vertex, EdgeKind> = new Map();

const EVALUATED_AT_LOAD: ReadonlySet<EdgeKind> = new Set<EdgeKind>(["load"]);

const KEPT_FOR_A_CALL: ReadonlySet<EdgeKind> = new Set<EdgeKind>(["deferred"]);

const EVALUATED_WHEN_CALLED: ReadonlySet<EdgeKind> = new Set<EdgeKind>(["load", "deferred"]);

const EVALUATED_WHEN_RUN: ReadonlySet<EdgeKind> = new Set<EdgeKind>(["load", "deferred", "lazy"]);

const EVERY_KIND: ReadonlySet<EdgeKind> = new Set<EdgeKind>(["type", "lazy", "deferred", "load"]);

/**
 * Builds the declaration graph of one source file.
 *
 * @param program Parsed source-file program.
 * @param sourceCode ESLint source and scope model.
 * @param options Wrapper names and the laziness of wrapped generator bodies.
 * @returns Vertices in file order with their reference and load-order queries.
 */
export function buildDeclarationGraph(
  program: TSESTree.Program,
  sourceCode: Readonly<TSESLint.SourceCode>,
  options: GraphOptions,
): DeclarationGraph {
  const index = collectVertices(program, sourceCode, options);
  const edges = collectReferences(index, sourceCode, options);
  const users = incomingEdges(edges);
  const needs = new Map<Vertex, ReadonlySet<Vertex>>();
  const closures = new Map<Vertex, ReadonlySet<Vertex>>();
  const loadNeeds = (vertex: Vertex): ReadonlySet<Vertex> => remembered(needs, vertex, () => loadNeedsOf(vertex, edges));
  return {
    vertices: index.vertices,
    usersOf: (declaration) => users.get(declaration) ?? NO_EDGES,
    loadNeeds,
    loadClosure: (vertex) =>
      remembered(closures, vertex, () => reachableFrom([...loadNeeds(vertex)], (reached) => [...loadNeeds(reached)])),
    reaches: (from, to) => reachableFrom([from], (reached) => targetsOf(reached, edges, EVERY_KIND)).has(to),
  };
}

function incomingEdges(edges: ReferenceEdges): ReadonlyMap<Vertex, ReadonlyMap<Vertex, EdgeKind>> {
  const incoming = new Map<Vertex, Map<Vertex, EdgeKind>>();
  for (const [user, outgoing] of edges) {
    for (const [declaration, kind] of outgoing) {
      incoming.set(declaration, (incoming.get(declaration) ?? new Map<Vertex, EdgeKind>()).set(user, kind));
    }
  }
  return incoming;
}

function remembered(
  needs: Map<Vertex, ReadonlySet<Vertex>>,
  vertex: Vertex,
  compute: () => ReadonlySet<Vertex>,
): ReadonlySet<Vertex> {
  const known = needs.get(vertex) ?? compute();
  needs.set(vertex, known);
  return known;
}

// What one vertex evaluates while the module loads: the declarations its `load`
// references name and whatever can be called through them. Once anything that
// can be called runs an effect, `lazy` references are evaluated too.
function loadNeedsOf(vertex: Vertex, edges: ReferenceEdges): ReadonlySet<Vertex> {
  const runsItself = vertex.kind === "value" && vertex.runsEffects;
  const start = targetsOf(vertex, edges, runsItself ? EVALUATED_WHEN_RUN : EVALUATED_AT_LOAD);
  const callable = reachableFrom(start, (reached) => targetsOf(reached, edges, EVALUATED_WHEN_CALLED));
  if (runsItself || [...callable].some((reached) => reached.runsEffects)) {
    return reachableFrom(start, (reached) => targetsOf(reached, edges, EVALUATED_WHEN_RUN));
  }
  return reachableFrom(start, (reached) => targetsOf(reached, edges, calledThrough(reached)));
}

// Naming a function may call it, which runs its body. Naming a value was
// evaluated where the value is declared; only the code the value keeps for
// later, such as a class method, can still run.
function calledThrough(reached: Vertex): ReadonlySet<EdgeKind> {
  return reached.kind === "function" ? EVALUATED_WHEN_CALLED : KEPT_FOR_A_CALL;
}

function targetsOf(vertex: Vertex, edges: ReferenceEdges, kinds: ReadonlySet<EdgeKind>): readonly Vertex[] {
  return [...(edges.get(vertex) ?? NO_EDGES)].flatMap(([target, kind]) => kinds.has(kind) ? [target] : []);
}

function reachableFrom(start: readonly Vertex[], next: (reached: Vertex) => readonly Vertex[]): ReadonlySet<Vertex> {
  const reached = new Set<Vertex>();
  const pending = [...start];
  for (let vertex = pending.pop(); vertex !== undefined; vertex = pending.pop()) {
    if (!reached.has(vertex)) {
      reached.add(vertex);
      pending.push(...next(vertex));
    }
  }
  return reached;
}
