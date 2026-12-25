/**
 * @file Reports an internal type or interface that sits above the first
 * declaration that uses it and is separated from it by other declarations.
 */

import { AST_NODE_TYPES, type TSESLint, type TSESTree } from "@typescript-eslint/utils";
import type { DeclarationGraph, Vertex } from "./declaration-model.js";
import { createRule } from "../utils/create-rule.js";
import { PRINCIPLE_URL } from "../utils/principles.js";
import { buildDeclarationGraph } from "./declaration-graph.js";
import { graphOptions } from "./declaration-options.js";

/**
 * Keeps a file's types reading top-down: an internal `type` or `interface`
 * sits below the first declaration that uses it, or directly above it. A type
 * is erased, so it can always move. A type that shares its name with a value
 * above that first user stays beside the value, and so does a type derived
 * from a value with `typeof` that sits directly below it. The rule does not
 * fix: a move has to carry comments, and several moves in one chain overlap.
 */
export const preferTypeBelowFirstUse = createRule<Options, MessageIds>({
  name: "prefer-type-below-first-use",
  meta: {
    type: "suggestion",
    docs: {
      description: "Keep an internal type or interface below the first declaration that uses it, or directly above it.",
      url: PRINCIPLE_URL.DISCIPLINE,
    },
    messages: {
      typeAboveFirstUse:
        "{{name}} is declared above {{user}}, the first declaration that uses it, with other declarations between them. Move it below {{user}}, or directly above it.",
    },
    schema: [
      {
        type: "object",
        properties: { exported: { type: "string", enum: ["exempt", "check"] } },
        additionalProperties: false,
      },
    ],
    fixable: undefined,
    hasSuggestions: false,
  },
  defaultOptions: [{}],
  create(context, [options]) {
    return {
      Program(program) {
        const graph = buildDeclarationGraph(program, context.sourceCode, graphOptions());
        const checksExported = options?.exported === "check";
        const derived = typesBesideTheirValue(graph, context.sourceCode);
        for (const declaration of graph.vertices) {
          if (isTypeDeclaration(declaration) && !derived.has(declaration) && (checksExported || !declaration.exported)) {
            reportAboveFirstUser(context, declaration, graph);
          }
        }
      },
    };
  },
});

type Options = readonly [{ readonly exported?: "check" | "exempt" }?];

type MessageIds = "typeAboveFirstUse";

// An ambient `declare` form describes a value that exists elsewhere, so it is not ordered as a type.
function isTypeDeclaration(declaration: Vertex): boolean {
  return (
    declaration.node.type === AST_NODE_TYPES.TSTypeAliasDeclaration ||
    declaration.node.type === AST_NODE_TYPES.TSInterfaceDeclaration
  );
}

// A type derived from a value with `typeof`, as in `type Variables =
// Config.Config.Success<typeof environment>` below `const environment`, is
// read with that value. It stays while only types derived from the same value
// sit between the two.
function typesBesideTheirValue(graph: DeclarationGraph, sourceCode: Readonly<TSESLint.SourceCode>): ReadonlySet<Vertex> {
  return new Set(graph.vertices.filter((vertex) => isTypeDeclaration(vertex) && isBesideItsValue(vertex, graph, sourceCode)));
}

function isBesideItsValue(type: Vertex, graph: DeclarationGraph, sourceCode: Readonly<TSESLint.SourceCode>): boolean {
  const value = graph.vertices.slice(0, type.index).reverse().find((vertex) => !isTypeDeclaration(vertex));
  if (value === undefined) {
    return false;
  }
  return graph.vertices
    .slice(value.index + 1, type.index + 1)
    .every((between) => queriedNames(between.node, sourceCode).some((name) => value.names.includes(name)));
}

// The first name of each `typeof` operand in a type, so `typeof Row.Type` names `Row`.
function queriedNames(node: TSESTree.Node, sourceCode: Readonly<TSESLint.SourceCode>): readonly string[] {
  if (node.type === AST_NODE_TYPES.TSTypeQuery) {
    return firstName(node.exprName);
  }
  const keys = sourceCode.visitorKeys[node.type] ?? [];
  return keys.flatMap((key) => childrenAt(node, key)).flatMap((child) => queriedNames(child, sourceCode));
}

function firstName(operand: TSESTree.TSTypeQuery["exprName"]): readonly string[] {
  let current: TSESTree.Node = operand;
  while (current.type === AST_NODE_TYPES.TSQualifiedName) {
    current = current.left;
  }
  return current.type === AST_NODE_TYPES.Identifier ? [current.name] : [];
}

function childrenAt(node: TSESTree.Node, key: string): readonly TSESTree.Node[] {
  const child: unknown = Reflect.get(node, key);
  const children: readonly unknown[] = Array.isArray(child) ? child : [child];
  return children.filter(isNode);
}

function isNode(value: unknown): value is TSESTree.Node {
  return typeof value === "object" && value !== null && "type" in value;
}

function reportAboveFirstUser(
  context: Readonly<TSESLint.RuleContext<MessageIds, Options>>,
  declaration: Vertex,
  graph: DeclarationGraph,
): void {
  const user = firstUser(declaration, graph);
  if (user === null || !isMovableBelow(declaration, user, graph)) {
    return;
  }
  context.report({
    node: declaration.nameNode,
    messageId: "typeAboveFirstUse",
    data: { name: declaration.names.join(", "), user: user.names.join(", ") },
  });
}

function firstUser(declaration: Vertex, graph: DeclarationGraph): Vertex | null {
  const [first] = [...graph.usersOf(declaration).keys()].sort((left, right) => left.index - right.index);
  return first ?? null;
}

function isMovableBelow(declaration: Vertex, user: Vertex, graph: DeclarationGraph): boolean {
  return (
    user.index > declaration.index &&
    user.names.length > 0 &&
    !graph.reaches(declaration, user) &&
    !staysWhereItIs(declaration, user, graph)
  );
}

function staysWhereItIs(declaration: Vertex, user: Vertex, graph: DeclarationGraph): boolean {
  return isDirectlyAbove(declaration, user, graph) || staysWithValue(declaration, user, graph);
}

// A contract type directly above the declaration it describes is read with
// it. Other types whose first user is the same declaration may sit between.
function isDirectlyAbove(declaration: Vertex, user: Vertex, graph: DeclarationGraph): boolean {
  return graph.vertices
    .slice(declaration.index + 1, user.index)
    .every((between) => isTypeDeclaration(between) && firstUser(between, graph) === user);
}

// A type that shares its name with a value, as in `const Row = Schema.Struct(...)`
// beside `type Row = typeof Row.Type`, is read with that value and sits where it does.
function staysWithValue(declaration: Vertex, user: Vertex, graph: DeclarationGraph): boolean {
  return graph.vertices.slice(0, user.index).some(
    (value) => value.kind !== "type" && value.names.some((name) => declaration.names.includes(name)),
  );
}
