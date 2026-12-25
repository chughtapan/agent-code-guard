/**
 * @file Defines a test-only rule that makes the declaration graph's load
 * needs observable: it reports each internal value that nothing at or above
 * its first user evaluates while the module loads.
 */

import type { TSESLint } from "@typescript-eslint/utils";
import type { DeclarationGraph, Vertex } from "../declaration-model.js";
import { createRule } from "../../utils/create-rule.js";
import { buildDeclarationGraph } from "../declaration-graph.js";
import { GRAPH_OPTION_PROPERTIES, graphOptions, type GraphRuleOptions } from "../declaration-options.js";

/**
 * Reports an internal value, class, enum or namespace that could sit below its
 * first user without changing what the module evaluates while it loads. A
 * value that is not reported is one the graph says must stay above that user.
 */
export const loadOrderProbe = createRule<Options, "freeAboveFirstUse">({
  name: "load-order-probe",
  meta: {
    type: "suggestion",
    docs: { description: "Observe which values the declaration graph leaves free to move below their first user." },
    messages: {
      freeAboveFirstUse: "{{name}} is declared above {{user}}, the first declaration that uses it.",
    },
    schema: [{ type: "object", properties: GRAPH_OPTION_PROPERTIES, additionalProperties: false }],
  },
  defaultOptions: [{}],
  create(context, [options]) {
    return {
      Program(program) {
        const graph = buildDeclarationGraph(program, context.sourceCode, graphOptions(options));
        for (const declaration of graph.vertices) {
          reportFree(context, declaration, graph);
        }
      },
    };
  },
});

type Options = readonly [GraphRuleOptions?];

function reportFree(
  context: Readonly<TSESLint.RuleContext<"freeAboveFirstUse", Options>>,
  declaration: Vertex,
  graph: DeclarationGraph,
): void {
  const user = declaration.kind === "value" && !declaration.exported ? firstUser(declaration, graph) : null;
  if (user === null || !isFreeBelow(declaration, user, graph)) {
    return;
  }
  context.report({
    node: declaration.nameNode,
    messageId: "freeAboveFirstUse",
    data: { name: declaration.names.join(", "), user: user.names.join(", ") },
  });
}

// The first declaration that evaluates the value, or the first that names it in a type when none does.
function firstUser(declaration: Vertex, graph: DeclarationGraph): Vertex | null {
  const users = [...graph.usersOf(declaration)].sort(([left], [right]) => left.index - right.index);
  const [first] = users.find(([, kind]) => kind !== "type") ?? users[0] ?? [null];
  return first;
}

function isFreeBelow(declaration: Vertex, user: Vertex, graph: DeclarationGraph): boolean {
  if (user.index < declaration.index || user.names.length === 0 || graph.reaches(declaration, user)) {
    return false;
  }
  return !graph.vertices.slice(0, user.index + 1).some((evaluated) => graph.loadNeeds(evaluated).has(declaration));
}
