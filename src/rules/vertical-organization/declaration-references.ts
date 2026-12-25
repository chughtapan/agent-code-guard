/**
 * @file Resolves every identifier reference between two top-level declarations
 * and classifies when it is evaluated.
 */

import { AST_NODE_TYPES, type TSESLint, type TSESTree } from "@typescript-eslint/utils";
import type { EdgeKind, GraphOptions, Vertex, VertexIndex } from "./declaration-model.js";
import { isFunctionExpression, isWrapperCall } from "./declaration-wrappers.js";

/** For each vertex, the declarations it references and the strongest kind of each reference. */
export type ReferenceEdges = ReadonlyMap<Vertex, ReadonlyMap<Vertex, EdgeKind>>;

/**
 * Collects the references each vertex makes to the other vertices of its file.
 *
 * @param index Vertices of the file and the declaration node each one owns.
 * @param sourceCode ESLint source and scope model.
 * @param options Wrapper names that defer a function argument.
 * @returns Outgoing edges by referencing vertex.
 */
export function collectReferences(
  index: VertexIndex,
  sourceCode: Readonly<TSESLint.SourceCode>,
  options: GraphOptions,
): ReferenceEdges {
  const edges = new Map<Vertex, Map<Vertex, EdgeKind>>();
  for (const variable of declaredVariables(index, sourceCode)) {
    const targets = declaringVertices(variable, index);
    for (const reference of variable.references) {
      addReference(edges, reference, targets, { index, options });
    }
  }
  return edges;
}

function declaredVariables(
  index: VertexIndex,
  sourceCode: Readonly<TSESLint.SourceCode>,
): ReadonlySet<TSESLint.Scope.Variable> {
  return new Set(index.vertices.flatMap((vertex) => sourceCode.getDeclaredVariables(vertex.node)));
}

// A name can be both a value and a type, as in `const Row = Schema.Struct(...)`
// beside `type Row = typeof Row.Type`, so each side resolves separately.
function declaringVertices(variable: TSESLint.Scope.Variable, index: VertexIndex): Targets {
  const declaring = [...new Set(variable.defs.flatMap((definition) => index.byNode.get(definition.node) ?? []))];
  return {
    values: declaring.filter((vertex) => !TYPE_ONLY_DECLARATIONS.has(vertex.node.type)),
    types: declaring.filter((vertex) => TYPE_DECLARATIONS.has(vertex.node.type)),
  };
}

interface Targets {
  readonly values: readonly Vertex[];
  readonly types: readonly Vertex[];
}

const TYPE_ONLY_DECLARATIONS: ReadonlySet<AST_NODE_TYPES> = new Set([
  AST_NODE_TYPES.TSTypeAliasDeclaration,
  AST_NODE_TYPES.TSInterfaceDeclaration,
]);

const TYPE_DECLARATIONS: ReadonlySet<AST_NODE_TYPES> = new Set([
  ...TYPE_ONLY_DECLARATIONS,
  AST_NODE_TYPES.ClassDeclaration,
  AST_NODE_TYPES.TSEnumDeclaration,
  AST_NODE_TYPES.TSModuleDeclaration,
]);

function addReference(
  edges: Map<Vertex, Map<Vertex, EdgeKind>>,
  reference: TSESLint.Scope.Reference,
  targets: Targets,
  context: ReferenceContext,
): void {
  const path = pathToVertex(reference.identifier, context.index);
  if (path === null) {
    return;
  }
  const kind = edgeKind(reference, path, context.options);
  const outgoing = edges.get(path.user) ?? new Map<Vertex, EdgeKind>();
  edges.set(path.user, outgoing);
  for (const target of sideOf(reference, targets)) {
    if (target !== path.user) {
      outgoing.set(target, stronger(outgoing.get(target) ?? kind, kind));
    }
  }
}

interface ReferenceContext {
  readonly index: VertexIndex;
  readonly options: GraphOptions;
}

function pathToVertex(identifier: TSESTree.Node, index: VertexIndex): ReferencePath | null {
  const nodes: TSESTree.Node[] = [];
  for (let current: TSESTree.Node | null | undefined = identifier; current != null; current = current.parent) {
    nodes.push(current);
    const user = index.byNode.get(current);
    if (user !== undefined) {
      return { user, nodes };
    }
  }
  return null;
}

interface ReferencePath {
  readonly user: Vertex;
  /** The identifier and each of its ancestors, ending at the user's node. */
  readonly nodes: readonly TSESTree.Node[];
}

function sideOf(reference: TSESLint.Scope.Reference, targets: Targets): readonly Vertex[] {
  return isTypeOnly(reference) ? targets.types : targets.values;
}

function isTypeOnly(reference: TSESLint.Scope.Reference): boolean {
  return reference.isTypeReference && !reference.isValueReference;
}

function stronger(current: EdgeKind, next: EdgeKind): EdgeKind {
  return STRENGTH[current] > STRENGTH[next] ? current : next;
}

const STRENGTH: Readonly<Record<EdgeKind, number>> = { type: 0, lazy: 1, deferred: 2, load: 3 };

// Anything not recognized as erased or deferred is evaluated at load. That is
// the safe direction: a `load` edge only ever keeps a declaration where it is.
// A value named outside `typeof`, such as a computed key of an interface,
// counts as evaluated, as it does for `no-use-before-define`.
function edgeKind(reference: TSESLint.Scope.Reference, path: ReferencePath, options: GraphOptions): EdgeKind {
  if (isTypeOnly(reference) || path.nodes.some((node) => node.type === AST_NODE_TYPES.TSTypeQuery)) {
    return "type";
  }
  // The reference waits for every boundary around it, so the one that waits longest decides.
  const boundaries = path.nodes.map((node, depth) => boundaryAt(node, { path, depth, options }));
  return boundaries.reduce((weakest, boundary) => stronger(weakest, boundary) === weakest ? boundary : weakest, "load");
}

function boundaryAt(node: TSESTree.Node, position: Position): Boundary {
  const { path, options } = position;
  if (node === path.user.body) {
    return path.user.lazyBody && options.lazyBodies ? "lazy" : "deferred";
  }
  return classMemberBoundary(node, position) ?? callbackBoundary(node, position);
}

function classMemberBoundary(node: TSESTree.Node, position: Position): Boundary | null {
  const { path, depth } = position;
  if (isInstanceField(node)) {
    return node.value === path.nodes[depth - 1] ? memberBoundary(node) : null;
  }
  if (node.type !== AST_NODE_TYPES.FunctionExpression || node.parent.type !== AST_NODE_TYPES.MethodDefinition) {
    return null;
  }
  // A parameter decorator sits inside the method's function but runs when the class is defined.
  const decorated = path.nodes.some((ancestor) => ancestor.type === AST_NODE_TYPES.Decorator);
  return decorated ? "load" : memberBoundary(node.parent);
}

/** When the code behind one node of a reference path runs, relative to the code around it. */
type Boundary = Exclude<EdgeKind, "type">;

interface Position {
  readonly path: ReferencePath;
  /** Index of the inspected node in the path. */
  readonly depth: number;
  readonly options: GraphOptions;
}

function isInstanceField(node: TSESTree.Node): node is TSESTree.AccessorProperty | TSESTree.PropertyDefinition {
  return (
    (node.type === AST_NODE_TYPES.PropertyDefinition || node.type === AST_NODE_TYPES.AccessorProperty) &&
    !node.static
  );
}

// A class that runs code while it is defined may call its own members there.
function memberBoundary(
  member: TSESTree.AccessorProperty | TSESTree.MethodDefinition | TSESTree.PropertyDefinition,
): Boundary {
  const body = member.parent;
  return body.parent.decorators.length > 0 || body.body.some(runsWhileDefined) ? "load" : "deferred";
}

function runsWhileDefined(member: TSESTree.ClassElement): boolean {
  if (member.type === AST_NODE_TYPES.StaticBlock) {
    return true;
  }
  if (member.type === AST_NODE_TYPES.TSIndexSignature) {
    return false;
  }
  if (member.decorators.length > 0) {
    return true;
  }
  const isField = member.type === AST_NODE_TYPES.PropertyDefinition || member.type === AST_NODE_TYPES.AccessorProperty;
  return isField && member.static && member.value !== null && member.value.type !== AST_NODE_TYPES.Literal;
}

// A function handed straight to a wrapper that keeps it for later. A generator
// waits until the effect built from it is run; a plain function handed to a
// function wrapper runs as soon as the wrapped function is called. A statement
// that also runs an effect may run the function at once, so there it stays `load`.
function callbackBoundary(node: TSESTree.Node, position: Position): Boundary {
  const { options, path } = position;
  if (path.user.runsEffects || !isKeptForLater(node, options.deferredCallbacks)) {
    return "load";
  }
  const runsWhenCalled = isWrapperCall(node.parent, options.functionWrappers) && !(node.generator && options.lazyBodies);
  return runsWhenCalled ? "deferred" : "lazy";
}

function isKeptForLater(
  node: TSESTree.Node,
  deferredCallbacks: ReadonlySet<string>,
): node is KeptFunction {
  if (!isFunctionExpression(node)) {
    return false;
  }
  const call = node.parent;
  return (
    call.type === AST_NODE_TYPES.CallExpression &&
    call.arguments.includes(node) &&
    isWrapperCall(call, deferredCallbacks)
  );
}

type KeptFunction = (TSESTree.ArrowFunctionExpression | TSESTree.FunctionExpression) & {
  readonly parent: TSESTree.CallExpression;
};
