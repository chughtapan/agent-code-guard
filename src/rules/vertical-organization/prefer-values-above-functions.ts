/**
 * @file Reports a top-level value that sits below a function, or below a class
 * that reads it, unless module evaluation order needs it there.
 */

import { AST_NODE_TYPES, type TSESLint, type TSESTree } from "@typescript-eslint/utils";
import type { DeclarationGraph, Vertex } from "./declaration-model.js";
import { createRule } from "../utils/create-rule.js";
import { PRINCIPLE_URL } from "../utils/principles.js";
import { buildDeclarationGraph } from "./declaration-graph.js";
import { GRAPH_OPTION_PROPERTIES, graphOptions, type GraphRuleOptions } from "./declaration-options.js";
import { withoutTypeWrappers } from "./declaration-wrappers.js";

/**
 * Keeps a file's values at the top: every `const`, `let` or `var` that is not
 * a function, and every `enum`, sits after the imports and above the first
 * function, so no function reads a value defined below it. A value that needs
 * a `const` function, a class or a namespace initialized while the module
 * loads has to follow them and is never reported. Neither is an evaluated
 * value that would move across a statement run for its effect. The rule does
 * not fix: a move has to carry comments, and several moves in one file overlap.
 */
export const preferValuesAboveFunctions = createRule<Options, MessageIds>({
  name: "prefer-values-above-functions",
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Keep top-level constants, schemas and enums above the first function, unless module evaluation order needs them below a const function or a class.",
      url: PRINCIPLE_URL.DISCIPLINE,
    },
    messages: {
      valueBelowFunction:
        "{{name}} is a value declared below the function {{above}}. Move it above {{above}}, with the values at the top of the file.",
      valueBelowReader:
        "{{name}} is a value declared below {{above}}, which reads it or a value built from it. Move it above {{above}}.",
    },
    schema: [{ type: "object", properties: GRAPH_OPTION_PROPERTIES, additionalProperties: false }],
    fixable: undefined,
    hasSuggestions: false,
  },
  defaultOptions: [{}],
  create(context, [options]) {
    return {
      Program(program) {
        const graph = buildDeclarationGraph(program, context.sourceCode, graphOptions(options));
        for (const value of graph.vertices.filter(isValue)) {
          reportBelow(context, value, graph);
        }
      },
    };
  },
});

type Options = readonly [GraphRuleOptions?];

type MessageIds = "valueBelowFunction" | "valueBelowReader";

const CREATED_WITHOUT_EVALUATION: ReadonlySet<AST_NODE_TYPES> = new Set([
  AST_NODE_TYPES.Literal,
  AST_NODE_TYPES.ArrowFunctionExpression,
  AST_NODE_TYPES.FunctionExpression,
]);

// A variable or an enum. A `const` bound to a function is a function, and one bound to a class is a class.
function isValue(vertex: Vertex): boolean {
  if (vertex.node.type === AST_NODE_TYPES.TSEnumDeclaration) {
    return true;
  }
  return vertex.node.type === AST_NODE_TYPES.VariableDeclarator && vertex.kind !== "function" && !bindsClass(vertex.node);
}

function bindsClass(declarator: TSESTree.VariableDeclarator): boolean {
  return declarator.init !== null && withoutTypeWrappers(declarator.init).type === AST_NODE_TYPES.ClassExpression;
}

function reportBelow(
  context: Readonly<TSESLint.RuleContext<MessageIds, Options>>,
  value: Vertex,
  graph: DeclarationGraph,
): void {
  const above = graph.vertices.slice(0, value.index).find((vertex) => belongsBelow(vertex, value, graph));
  if (above === undefined || isHeldBelow(value, graph) || crossesEffect(value, above, graph)) {
    return;
  }
  context.report({
    node: value.nameNode,
    messageId: above.kind === "function" ? "valueBelowFunction" : "valueBelowReader",
    data: { name: value.names.join(", "), above: above.names.join(", ") || "the default export" },
  });
}

// Every function sits below the values. A class or a namespace sits where its
// author puts it, so only one that reads the value has to follow it.
function belongsBelow(vertex: Vertex, value: Vertex, graph: DeclarationGraph): boolean {
  if (vertex.kind === "function") {
    return true;
  }
  return isInitializedInPlace(vertex) && graph.vertices.some((read) => readsThrough(vertex, read, value, graph));
}

// The reader names `read`, which is the value or a value built from it. A value
// held below the reader is defined there, so what it is built from stays too.
function readsThrough(reader: Vertex, read: Vertex, value: Vertex, graph: DeclarationGraph): boolean {
  if ((graph.usersOf(read).get(reader) ?? "type") === "type") {
    return false;
  }
  return read === value || (isValue(read) && graph.loadClosure(read).has(value) && !isHeldBelow(read, graph));
}

// The value is evaluated after a declaration that no rule moves above the
// functions: a `function` declaration is hoisted, and another value moves up with this one.
function isHeldBelow(value: Vertex, graph: DeclarationGraph): boolean {
  return [...graph.loadClosure(value)].some(
    (needed) => isInitializedInPlace(needed) || isConstFunction(needed),
  );
}

function isConstFunction(vertex: Vertex): boolean {
  return vertex.kind === "function" && vertex.node.type !== AST_NODE_TYPES.FunctionDeclaration;
}

// A class, a `const` bound to a class, or a namespace that is not ambient.
function isInitializedInPlace(vertex: Vertex): boolean {
  if (vertex.kind !== "value") {
    return false;
  }
  if (vertex.node.type === AST_NODE_TYPES.VariableDeclarator) {
    return bindsClass(vertex.node);
  }
  return vertex.node.type === AST_NODE_TYPES.ClassDeclaration || vertex.node.type === AST_NODE_TYPES.TSModuleDeclaration;
}

// A statement that declares nothing runs for its effect. Moving a value across
// it changes which of the two is evaluated first, which shows unless the value
// is built only from literals.
function crossesEffect(value: Vertex, above: Vertex, graph: DeclarationGraph): boolean {
  return (
    !isBuiltFromLiterals(value.node) &&
    graph.vertices.slice(above.index + 1, value.index).some((crossed) => crossed.kind === "value" && crossed.names.length === 0)
  );
}

function isBuiltFromLiterals(node: TSESTree.Node): boolean {
  if (node.type === AST_NODE_TYPES.TSEnumDeclaration) {
    return node.body.members.every((member) => member.initializer === undefined || isLiteralValue(member.initializer));
  }
  return node.type === AST_NODE_TYPES.VariableDeclarator && (node.init === null || isLiteralValue(node.init));
}

function isLiteralValue(expression: TSESTree.Node): boolean {
  const value = withoutTypeWrappers(expression);
  return CREATED_WITHOUT_EVALUATION.has(value.type) || (literalParts(value)?.every(isLiteralValue) ?? false);
}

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
