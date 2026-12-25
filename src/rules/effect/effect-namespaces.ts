/**
 * @file Shared knowledge about the `effect` package's namespace surface.
 * Used by the prefer-effect-platform and tag-discriminant rules to
 * distinguish Effect-runtime imports and Effect-flavored types from
 * unrelated user code, and by the control-flow rules to resolve a call
 * to the `Effect` module it was imported from.
 */

import { AST_NODE_TYPES, TSESLint, type TSESTree } from "@typescript-eslint/utils";
import { getStaticMemberExpression } from "../utils/ast-refinement/index.js";

/**
 * Top-level namespaces from the `effect` package that don't pull in an
 * Effect runtime — typed data, FP combinators, pattern-matching helpers.
 * Importing only these does not make a file effectful.
 *
 * `Schema` and `ParseResult` are deliberately absent: `Schema.decodeUnknown(s)(input)`
 * returns an `Effect`, so a file using them runs an Effect program.
 */
export const PURE_EFFECT_NAMESPACES: ReadonlySet<string> = new Set([
  "Array",
  "BigDecimal",
  "BigInt",
  "Boolean",
  "Brand",
  "Cause",
  "Chunk",
  "Data",
  "Duration",
  "Either",
  "Equal",
  "Equivalence",
  "Exit",
  "FastCheck",
  "Function",
  "Hash",
  "HashMap",
  "HashSet",
  "JSONSchema",
  "List",
  "Match",
  "MutableHashMap",
  "MutableHashSet",
  "MutableList",
  "MutableQueue",
  "Number",
  "Option",
  "Order",
  "Predicate",
  "Record",
  "RedBlackTree",
  "SortedMap",
  "SortedSet",
  "String",
  "Struct",
  "Tuple",
  "flow",
  "identity",
  "pipe",
]);

/**
 * Names that appear in `checker.typeToString()` output for Effect-flavored
 * tagged unions and runtime types. Used to recognize when a value's
 * TypeScript type belongs to the Effect ecosystem.
 */
const EFFECT_TAGGED_TYPE_NAMES: readonly string[] = [
  "Effect",
  "Either",
  "Option",
  "Exit",
  "Cause",
  "Fiber",
  "Stream",
  "ParseResult",
  "TaggedError",
  "TaggedClass",
  "TaggedEnum",
];

/**
 * Word-boundary regex built from `EFFECT_TAGGED_TYPE_NAMES`. Matches the
 * type-name string emitted by the TypeScript checker for Effect-flavored
 * values.
 */
export const EFFECT_TAGGED_TYPE_PATTERN = new RegExp(
  `\\b(?:${EFFECT_TAGGED_TYPE_NAMES.join("|")})\\b`,
);

const FUNCTION_WRAPPERS: ReadonlySet<string | null> = new Set(["fn", "fnUntraced"]);

const EFFECT_MODULE = "effect/Effect";

const EFFECT_PACKAGE = "effect";

/**
 * Names the member of the `effect` package's `Effect` module that an
 * expression refers to. Follows the import binding, so `Effect.map`,
 * an aliased `E.map`, `fx.Effect.map` on a package namespace import,
 * and `map` imported from `effect/Effect` all resolve to `"map"`. An
 * object that is merely named `Effect` does not resolve.
 * @param sourceCode The current file's scope manager.
 * @param node The expression that may refer to an `Effect` module member.
 * @returns The member name, or `null` when the expression is something else.
 */
export function effectModuleMemberName(sourceCode: ScopeLookup, node: TSESTree.Node): string | null {
  if (node.type === AST_NODE_TYPES.Identifier) {
    return namedImportFrom(sourceCode, node, EFFECT_MODULE);
  }
  const member = getStaticMemberExpression(node);
  if (member === null || !isEffectModule(sourceCode, member.object)) {
    return null;
  }
  return member.property.name;
}

/**
 * Tests whether a callee is one of the `Effect` calls that turn a function
 * body into an effectful function: `Effect.fn(...)`, `Effect.fnUntraced(...)`
 * and the `Effect.fn("name")(...)` call that wraps a named body. The object is
 * matched by the name `Effect`, as written.
 * @param callee The callee of the call that receives the body.
 * @returns Whether the call wraps its function argument.
 */
export function isEffectFunctionWrapper(callee: TSESTree.Expression): boolean {
  return FUNCTION_WRAPPERS.has(wrapperMemberName(callee));
}

/**
 * Tests whether a callee is one of the `Effect` calls that drive a generator:
 * the function wrappers and `Effect.gen(...)`.
 * @param callee The callee of the call that receives the generator.
 * @returns Whether Effect runs the generator passed to the call.
 */
export function isEffectGeneratorRunner(callee: TSESTree.Expression): boolean {
  const name = wrapperMemberName(callee);
  return name === "gen" || FUNCTION_WRAPPERS.has(name);
}

// Only `Effect.fn` is curried: `Effect.fn("name")` returns the wrapper itself.
function wrapperMemberName(callee: TSESTree.Expression): string | null {
  if (callee.type !== AST_NODE_TYPES.CallExpression) {
    return memberOfObjectNamedEffect(callee);
  }
  return memberOfObjectNamedEffect(callee.callee) === "fn" ? "fn" : null;
}

function memberOfObjectNamedEffect(node: TSESTree.Node): string | null {
  const member = getStaticMemberExpression(node);
  if (
    member === null ||
    member.object.type !== AST_NODE_TYPES.Identifier ||
    member.object.name !== "Effect"
  ) {
    return null;
  }
  return member.property.name;
}

interface ScopeLookup {
  getScope(node: TSESTree.Node): TSESLint.Scope.Scope;
}

function isEffectModule(sourceCode: ScopeLookup, node: TSESTree.Expression): boolean {
  if (node.type === AST_NODE_TYPES.Identifier) {
    return (
      namedImportFrom(sourceCode, node, EFFECT_PACKAGE) === "Effect" ||
      isNamespaceImportOf(sourceCode, node, EFFECT_MODULE)
    );
  }
  const member = getStaticMemberExpression(node);
  return (
    member !== null &&
    member.property.name === "Effect" &&
    member.object.type === AST_NODE_TYPES.Identifier &&
    isNamespaceImportOf(sourceCode, member.object, EFFECT_PACKAGE)
  );
}

function namedImportFrom(
  sourceCode: ScopeLookup,
  identifier: TSESTree.Identifier,
  source: string,
): string | null {
  const binding = importBinding(sourceCode, identifier);
  if (binding?.source !== source || binding.clause.type !== AST_NODE_TYPES.ImportSpecifier) {
    return null;
  }
  const { imported } = binding.clause;
  return imported.type === AST_NODE_TYPES.Identifier ? imported.name : imported.value;
}

function isNamespaceImportOf(
  sourceCode: ScopeLookup,
  identifier: TSESTree.Identifier,
  source: string,
): boolean {
  const binding = importBinding(sourceCode, identifier);
  return (
    binding?.source === source && binding.clause.type === AST_NODE_TYPES.ImportNamespaceSpecifier
  );
}

function importBinding(sourceCode: ScopeLookup, identifier: TSESTree.Identifier): ImportBinding | null {
  let scope: TSESLint.Scope.Scope | null = sourceCode.getScope(identifier);
  while (scope !== null) {
    const variable = scope.set.get(identifier.name);
    if (variable !== undefined) {
      return importClause(variable);
    }
    scope = scope.upper;
  }
  return null;
}

interface ImportBinding {
  readonly clause: TSESTree.ImportClause;
  readonly source: string;
}

function importClause(variable: TSESLint.Scope.Variable): ImportBinding | null {
  const definition = variable.defs[0];
  if (
    definition?.type !== TSESLint.Scope.DefinitionType.ImportBinding ||
    definition.parent.type !== AST_NODE_TYPES.ImportDeclaration ||
    definition.node.type === AST_NODE_TYPES.TSImportEqualsDeclaration
  ) {
    return null;
  }
  return { clause: definition.node, source: definition.parent.source.value };
}
