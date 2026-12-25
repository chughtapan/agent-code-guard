/**
 * @file Defines the records of a file's declaration graph: one vertex for each
 * top-level statement and one classified edge for each reference between two
 * of them.
 */

import type { TSESTree } from "@typescript-eslint/utils";

/** The reference graph of one file's top-level declarations. */
export interface DeclarationGraph {
  /** Every top-level statement after the imports, in file order. */
  readonly vertices: readonly Vertex[];
  /**
   * Lists the declarations that reference one declaration.
   *
   * @param declaration Declaration being referenced.
   * @returns Each referencing vertex with its strongest reference kind.
   */
  usersOf(declaration: Vertex): ReadonlyMap<Vertex, EdgeKind>;
  /**
   * Lists what must be initialized before one vertex is evaluated.
   *
   * @param vertex Vertex evaluated when the module loads.
   * @returns Declarations that must sit above the vertex.
   */
  loadNeeds(vertex: Vertex): ReadonlySet<Vertex>;
  /**
   * Lists everything that must be initialized before one vertex is evaluated:
   * its load needs, their load needs, and so on.
   *
   * @param vertex Vertex evaluated when the module loads.
   * @returns Declarations that must sit above the vertex, directly or through another.
   */
  loadClosure(vertex: Vertex): ReadonlySet<Vertex>;
  /**
   * Tests whether one vertex references another, directly or through others.
   *
   * @param from Vertex whose references are followed.
   * @param to Vertex searched for.
   * @returns Whether a chain of references leads from one to the other.
   */
  reaches(from: Vertex, to: Vertex): boolean;
}

/** One top-level statement, unwrapped from `export`. */
export interface Vertex {
  readonly kind: VertexKind;
  /** Position among the file's vertices. */
  readonly index: number;
  /** The declaration, the declarator, or the whole statement when it declares nothing. */
  readonly node: TSESTree.Node;
  /** Names the vertex binds; empty for a statement that declares nothing. */
  readonly names: readonly string[];
  /** Node a diagnostic about the vertex points at. */
  readonly nameNode: TSESTree.Node;
  readonly exported: boolean;
  /** The function whose body runs only when the vertex is called. */
  readonly body: FunctionNode | null;
  /** Whether calling the vertex returns an effect before its body runs. */
  readonly lazyBody: boolean;
  /** Whether the statement names a function that runs an effect. */
  readonly runsEffects: boolean;
}

/**
 * What a vertex is when the module loads: a callable whose body is deferred, a
 * value that is evaluated, or a declaration that is erased.
 */
export type VertexKind = "function" | "value" | "type";

/** Function nodes whose bodies can be deferred. */
export type FunctionNode =
  | TSESTree.ArrowFunctionExpression
  | TSESTree.FunctionDeclaration
  | TSESTree.FunctionExpression;

/**
 * When a reference is evaluated: never (`type`), when an effect built from its
 * enclosing function is run (`lazy`), when its enclosing function is called or
 * its class is used (`deferred`), or when the module loads (`load`).
 */
export type EdgeKind = "type" | "lazy" | "deferred" | "load";

/** Names of the calls that decide which functions are deferred. */
export interface GraphOptions {
  /** Calls whose first argument is the function a `const` is bound to. */
  readonly functionWrappers: ReadonlySet<string>;
  /** Calls that keep a function argument for later instead of calling it. */
  readonly deferredCallbacks: ReadonlySet<string>;
  /** Calls that build a program from a function or from another call, so a `const` bound to one is function-like. */
  readonly programConstructors: ReadonlySet<string>;
  /** Whether a generator passed to a function wrapper runs only when its result is run. */
  readonly lazyBodies: boolean;
}

/** The vertices of one file and the declaration node each one owns. */
export interface VertexIndex {
  readonly vertices: readonly Vertex[];
  /** Vertex by declaration node, including the overload signatures folded into it. */
  readonly byNode: ReadonlyMap<TSESTree.Node, Vertex>;
}
