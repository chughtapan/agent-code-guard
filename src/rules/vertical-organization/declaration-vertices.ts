/**
 * @file Turns the top-level statements of a file into declaration-graph
 * vertices and classifies each one as a function, a value or a type.
 */

import { AST_NODE_TYPES, type TSESLint, type TSESTree } from "@typescript-eslint/utils";
import type { FunctionNode, GraphOptions, Vertex, VertexIndex, VertexKind } from "./declaration-model.js";
import { isFunctionExpression, isWrapperCall, withoutTypeWrappers } from "./declaration-wrappers.js";

const STATEMENTS_WITHOUT_VERTEX: ReadonlySet<AST_NODE_TYPES> = new Set([
  AST_NODE_TYPES.ImportDeclaration,
  AST_NODE_TYPES.TSImportEqualsDeclaration,
  AST_NODE_TYPES.ExportAllDeclaration,
  AST_NODE_TYPES.TSNamespaceExportDeclaration,
]);

const DEFAULT_EXPORT_DECLARATIONS: ReadonlySet<AST_NODE_TYPES> = new Set([
  AST_NODE_TYPES.FunctionDeclaration,
  AST_NODE_TYPES.ClassDeclaration,
  AST_NODE_TYPES.TSDeclareFunction,
  AST_NODE_TYPES.TSInterfaceDeclaration,
  AST_NODE_TYPES.TSEnumDeclaration,
]);

// `run`, `runSync`, `runPromise`, `runFork`, `runMain`: a statement naming one
// of them may execute deferred code while the module loads.
const EFFECT_RUNNER_NAME = /^run(?:[A-Z]|$)/u;

const ERASED_DECLARATIONS: ReadonlySet<AST_NODE_TYPES> = new Set([
  AST_NODE_TYPES.TSTypeAliasDeclaration,
  AST_NODE_TYPES.TSInterfaceDeclaration,
  AST_NODE_TYPES.TSDeclareFunction,
]);

/**
 * Collects one vertex for each top-level statement that is not an import or a
 * bare export list. Overload signatures belong to their implementation.
 *
 * @param program Parsed source-file program.
 * @param sourceCode ESLint source and scope model.
 * @param options Wrapper names that make a `const` a function.
 * @returns The vertices in file order and the declaration node each one owns.
 */
export function collectVertices(
  program: TSESTree.Program,
  sourceCode: Readonly<TSESLint.SourceCode>,
  options: GraphOptions,
): VertexIndex {
  const seeds = program.body.flatMap(seedsOf);
  const implemented = new Set(seeds.flatMap((seed) => implementationName(seed.node)));
  const context: VertexContext = { sourceCode, options, exportedNames: exportedLocalNames(program) };
  const vertices = seeds
    .filter((seed) => !isOverloadSignature(seed.node, implemented))
    .map((seed, index) => vertexOf(seed, index, context));
  return { vertices, byNode: nodeIndex(vertices, seeds) };
}

interface VertexContext {
  readonly sourceCode: Readonly<TSESLint.SourceCode>;
  readonly options: GraphOptions;
  readonly exportedNames: ReadonlySet<string>;
}

function seedsOf(statement: TSESTree.ProgramStatement): readonly Seed[] {
  if (STATEMENTS_WITHOUT_VERTEX.has(statement.type)) {
    return [];
  }
  if (statement.type === AST_NODE_TYPES.ExportNamedDeclaration) {
    return statement.declaration === null ? [] : declaredNodes(statement.declaration, true);
  }
  if (statement.type !== AST_NODE_TYPES.ExportDefaultDeclaration) {
    return declaredNodes(statement, false);
  }
  return DEFAULT_EXPORT_DECLARATIONS.has(statement.declaration.type)
    ? declaredNodes(statement.declaration, true)
    : [{ node: statement, exportedDirectly: false }];
}

interface Seed {
  readonly node: TSESTree.Node;
  readonly exportedDirectly: boolean;
}

function declaredNodes(node: TSESTree.Node, exportedDirectly: boolean): readonly Seed[] {
  const nodes = node.type === AST_NODE_TYPES.VariableDeclaration ? node.declarations : [node];
  return nodes.map((declared) => ({ node: declared, exportedDirectly }));
}

function implementationName(node: TSESTree.Node): readonly string[] {
  return node.type === AST_NODE_TYPES.FunctionDeclaration && node.id !== null ? [node.id.name] : [];
}

function isOverloadSignature(node: TSESTree.Node, implemented: ReadonlySet<string>): boolean {
  return node.type === AST_NODE_TYPES.TSDeclareFunction && node.id !== null && implemented.has(node.id.name);
}

function exportedLocalNames(program: TSESTree.Program): ReadonlySet<string> {
  return new Set(program.body.flatMap(namesExportedBy));
}

function namesExportedBy(statement: TSESTree.ProgramStatement): readonly string[] {
  if (statement.type === AST_NODE_TYPES.ExportNamedDeclaration && statement.source === null) {
    return statement.specifiers.flatMap((specifier) => identifierName(specifier.local));
  }
  if (statement.type === AST_NODE_TYPES.ExportDefaultDeclaration) {
    return identifierName(statement.declaration);
  }
  return statement.type === AST_NODE_TYPES.TSExportAssignment ? identifierName(statement.expression) : [];
}

function identifierName(node: TSESTree.Node): readonly string[] {
  return node.type === AST_NODE_TYPES.Identifier ? [node.name] : [];
}

function vertexOf(seed: Seed, index: number, context: VertexContext): Vertex {
  const names = moduleNames(seed.node, context.sourceCode);
  return {
    ...shapeOf(seed.node, context.options),
    index,
    node: seed.node,
    names,
    nameNode: nameNodeOf(seed.node),
    exported: seed.exportedDirectly || names.some((name) => context.exportedNames.has(name)),
    runsEffects: context.sourceCode.getTokens(seed.node).some((token) => EFFECT_RUNNER_NAME.test(token.value)),
  };
}

function moduleNames(node: TSESTree.Node, sourceCode: Readonly<TSESLint.SourceCode>): readonly string[] {
  const declared = sourceCode.getDeclaredVariables(node);
  return [...new Set(declared.flatMap((variable) => isModuleScope(variable.scope) ? [variable.name] : []))];
}

function isModuleScope(scope: TSESLint.Scope.Scope): boolean {
  const type: string = scope.type;
  return type === "module" || type === "global";
}

function nameNodeOf(node: TSESTree.Node): TSESTree.Node {
  return "id" in node && node.id !== null ? node.id : node;
}

function shapeOf(node: TSESTree.Node, options: GraphOptions): Shape {
  if (isErasedDeclaration(node)) {
    return shape("type");
  }
  if (node.type === AST_NODE_TYPES.FunctionDeclaration) {
    return { kind: "function", body: node, lazyBody: false };
  }
  return node.type === AST_NODE_TYPES.VariableDeclarator ? declaratorShape(node, options) : shape("value");
}

type Shape = Pick<Vertex, "body" | "kind" | "lazyBody">;

function shape(kind: VertexKind): Shape {
  return { kind, body: null, lazyBody: false };
}

function isErasedDeclaration(node: TSESTree.Node): boolean {
  if (ERASED_DECLARATIONS.has(node.type)) {
    return true;
  }
  const declaration = node.type === AST_NODE_TYPES.VariableDeclarator ? node.parent : node;
  return "declare" in declaration && declaration.declare;
}

function declaratorShape(declarator: TSESTree.VariableDeclarator, options: GraphOptions): Shape {
  const body = constFunction(declarator, options.functionWrappers);
  if (body === null) {
    // A program is built when the module loads and runs later, so nothing in it is a deferred body.
    return shape(constProgram(declarator, options.programConstructors) === null ? "value" : "function");
  }
  // Only a generator handed to a wrapper is lazy: the wrapper returns before the body runs.
  const wrapped = body.parent.type === AST_NODE_TYPES.CallExpression;
  return { kind: "function", body, lazyBody: wrapped && body.generator };
}

/**
 * Finds the function a `const` is bound to: its arrow or function-expression
 * initializer, or the first argument of a function wrapper call.
 *
 * @param declarator Declarator to inspect.
 * @param wrappers Dotted names of the function wrappers, such as `Effect.fn`.
 * @returns The function, or `null` when the declarator binds anything else.
 */
export function constFunction(
  declarator: TSESTree.VariableDeclarator,
  wrappers: ReadonlySet<string>,
): FunctionNode | null {
  if (declarator.parent.kind !== "const" || declarator.init === null) {
    return null;
  }
  const initializer = withoutTypeWrappers(declarator.init);
  return isFunctionExpression(initializer) ? initializer : wrappedFunction(initializer, wrappers);
}

/**
 * Finds the program a `const` is bound to: a call to a program constructor
 * that is handed a function or the result of another call, as in
 * `Effect.gen(function* () {})` or `Layer.effect(Tag, load())`, with or
 * without a `.pipe(...)` after it.
 *
 * @param declarator Declarator to inspect.
 * @param constructors Dotted names of the program constructors, such as `Effect.gen`.
 * @returns The initializer, or `null` when the declarator binds anything else.
 */
export function constProgram(
  declarator: TSESTree.VariableDeclarator,
  constructors: ReadonlySet<string>,
): TSESTree.Expression | null {
  if (declarator.parent.kind !== "const" || declarator.init === null) {
    return null;
  }
  return isProgram(declarator.init, constructors) ? declarator.init : null;
}

function isProgram(expression: TSESTree.Node, constructors: ReadonlySet<string>): boolean {
  const call = withoutTypeWrappers(expression);
  if (call.type !== AST_NODE_TYPES.CallExpression) {
    return false;
  }
  if (isPipeCall(call.callee)) {
    return isProgram(call.callee.object, constructors);
  }
  return isWrapperCall(call, constructors) && call.arguments.some(buildsProgram);
}

function isPipeCall(callee: TSESTree.Node): callee is TSESTree.MemberExpressionNonComputedName {
  return (
    callee.type === AST_NODE_TYPES.MemberExpression &&
    !callee.computed &&
    callee.property.type === AST_NODE_TYPES.Identifier &&
    callee.property.name === "pipe"
  );
}

// A function to run later, or what a call returned. A name or a literal is data handed to the constructor.
function buildsProgram(argument: TSESTree.Node): boolean {
  const built = withoutTypeWrappers(argument);
  return isFunctionExpression(built) || built.type === AST_NODE_TYPES.CallExpression;
}

// The function handed to `W(fn)` or `W(...)(fn)` as its first argument.
function wrappedFunction(initializer: TSESTree.Node, wrappers: ReadonlySet<string>): FunctionNode | null {
  if (initializer.type !== AST_NODE_TYPES.CallExpression || !isWrapperCall(initializer, wrappers)) {
    return null;
  }
  const [first] = initializer.arguments;
  if (first === undefined) {
    return null;
  }
  const body = withoutTypeWrappers(first);
  return isFunctionExpression(body) ? body : null;
}

function nodeIndex(vertices: readonly Vertex[], seeds: readonly Seed[]): ReadonlyMap<TSESTree.Node, Vertex> {
  const byNode = new Map<TSESTree.Node, Vertex>(vertices.map((vertex) => [vertex.node, vertex]));
  const implementations = new Map(
    vertices.flatMap((vertex) => implementationName(vertex.node).map((name) => [name, vertex] as const)),
  );
  for (const { node } of seeds) {
    const implementation = node.type === AST_NODE_TYPES.TSDeclareFunction && node.id !== null
      ? implementations.get(node.id.name)
      : undefined;
    if (implementation !== undefined) {
      byNode.set(node, implementation);
    }
  }
  return byNode;
}
