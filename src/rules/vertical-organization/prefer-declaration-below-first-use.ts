/**
 * @file Reports an internal constant, class or type that sits above the first
 * declaration that uses it, unless module evaluation order needs it there.
 */

import { AST_NODE_TYPES, type TSESLint, type TSESTree } from "@typescript-eslint/utils";
import type { DeclarationGraph, Vertex } from "./declaration-model.js";
import { createRule } from "../utils/create-rule.js";
import { PRINCIPLE_URL } from "../utils/principles.js";
import { buildDeclarationGraph } from "./declaration-graph.js";
import { GRAPH_OPTION_PROPERTIES, graphOptions, type GraphRuleOptions } from "./declaration-options.js";
import { withoutTypeWrappers } from "./declaration-wrappers.js";

/**
 * Keeps a file reading top-down: an internal constant, schema, class or type
 * sits below the first declaration that uses it. A declaration that something
 * at or above that first user evaluates while the module loads must stay above
 * it and is never reported. Neither is an evaluated declaration that would
 * move across a statement run for its effect, nor a type that shares its name
 * with a value above that first user. The rule does not fix: a move has to
 * carry comments, and several moves in one chain overlap.
 */
export const preferDeclarationBelowFirstUse = createRule<Options, MessageIds>({
  name: "prefer-declaration-below-first-use",
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Keep an internal constant, class or type below the first declaration that uses it, unless module evaluation order needs it above.",
      url: PRINCIPLE_URL.DISCIPLINE,
    },
    messages: {
      declarationAboveFirstUse:
        "{{name}} is declared above {{user}}, the first declaration that uses it. Move it below {{user}}.",
    },
    schema: [
      {
        type: "object",
        properties: {
          ...GRAPH_OPTION_PROPERTIES,
          exported: { type: "string", enum: ["exempt", "check"] },
        },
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
        const graph = buildDeclarationGraph(program, context.sourceCode, graphOptions(options));
        const checksExported = options?.exported === "check";
        for (const declaration of graph.vertices) {
          if (checksExported || !declaration.exported) {
            reportAboveFirstUser(context, declaration, graph);
          }
        }
      },
    };
  },
});

type Options = readonly [(GraphRuleOptions & { readonly exported?: "check" | "exempt" })?];

type MessageIds = "declarationAboveFirstUse";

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
    messageId: "declarationAboveFirstUse",
    data: { name: declaration.names.join(", "), user: user.names.join(", ") },
  });
}

// A function is ordered by `prefer-stepdown-function-order`.
function firstUser(declaration: Vertex, graph: DeclarationGraph): Vertex | null {
  if (declaration.kind === "function") {
    return null;
  }
  const users = [...graph.usersOf(declaration)].sort(([left], [right]) => left.index - right.index);
  const evaluating = declaration.kind === "value" ? users.find(([, kind]) => kind !== "type") : undefined;
  const [first] = evaluating ?? users[0] ?? [null];
  return first;
}

function isMovableBelow(declaration: Vertex, user: Vertex, graph: DeclarationGraph): boolean {
  if (user.index < declaration.index || user.names.length === 0 || graph.reaches(declaration, user)) {
    return false;
  }
  if (staysWithValue(declaration, user, graph)) {
    return false;
  }
  const evaluatedFirst = graph.vertices.slice(0, user.index + 1);
  return (
    !evaluatedFirst.some((evaluated) => graph.loadNeeds(evaluated).has(declaration)) &&
    !crossesEffect(declaration, evaluatedFirst)
  );
}

// A type that shares its name with a value, as in `const Row = Schema.Struct(...)`
// beside `type Row = typeof Row.Type`, is read with that value and sits where it does.
function staysWithValue(declaration: Vertex, user: Vertex, graph: DeclarationGraph): boolean {
  return (
    declaration.kind === "type" &&
    graph.vertices.slice(0, user.index).some(
      (value) => value.kind !== "type" && value.names.some((name) => declaration.names.includes(name)),
    )
  );
}

// A statement that declares nothing runs for its effect. Moving a declaration
// across it changes which of the two is evaluated first, which shows unless
// the declaration only builds a value from literals.
function crossesEffect(declaration: Vertex, evaluatedFirst: readonly Vertex[]): boolean {
  return (
    declaration.kind === "value" &&
    !isBuiltFromLiterals(declaration.node) &&
    evaluatedFirst.slice(declaration.index + 1).some((crossed) => crossed.kind === "value" && crossed.names.length === 0)
  );
}

function isBuiltFromLiterals(node: TSESTree.Node): boolean {
  return node.type === AST_NODE_TYPES.VariableDeclarator && (node.init === null || isLiteralValue(node.init));
}

function isLiteralValue(expression: TSESTree.Node): boolean {
  const value = withoutTypeWrappers(expression);
  return CREATED_WITHOUT_EVALUATION.has(value.type) || (literalParts(value)?.every(isLiteralValue) ?? false);
}

const CREATED_WITHOUT_EVALUATION: ReadonlySet<AST_NODE_TYPES> = new Set([
  AST_NODE_TYPES.Literal,
  AST_NODE_TYPES.ArrowFunctionExpression,
  AST_NODE_TYPES.FunctionExpression,
]);

// The expressions a composite literal evaluates, or `null` for any other expression.
// A spread element or a computed property is returned as it is, and is not a literal value.
function literalParts(value: TSESTree.Node): readonly TSESTree.Node[] | null {
  if (value.type === AST_NODE_TYPES.TemplateLiteral) {
    return value.expressions;
  }
  if (value.type === AST_NODE_TYPES.UnaryExpression) {
    return value.operator === "delete" ? null : [value.argument];
  }
  if (value.type === AST_NODE_TYPES.ArrayExpression) {
    return value.elements.flatMap((element) => element ?? []);
  }
  if (value.type !== AST_NODE_TYPES.ObjectExpression) {
    return null;
  }
  return value.properties.map((property) =>
    property.type === AST_NODE_TYPES.Property && !property.computed ? property.value : property
  );
}
