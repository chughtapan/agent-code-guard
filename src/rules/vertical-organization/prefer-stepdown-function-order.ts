/**
 * @file Enforces caller-before-callee narrative order within deterministic story bands.
 */

import type { TSESLint, TSESTree } from "@typescript-eslint/utils";
import type { FunctionImplementation, Implementation, Violation } from "./stepdown-model.js";
import { createRule } from "../utils/create-rule.js";
import { PRINCIPLE_URL } from "../utils/principles.js";
import { collectCalleesBelowCaller, collectViolatingEdges } from "./stepdown-graph.js";
import {
  collectImplementations,
  diagnosticDeclaration,
  groupByContainer,
} from "./stepdown-implementations.js";

type MessageIds = "declarationOutOfStoryBand" | "callerMustPrecedeCallee" | "cyclicCallerMustPrecedeCallee";

/**
 * Enforces exported/internal and class visibility story bands before ordering
 * direct local calls within each band. An exported function that an earlier
 * function calls may sit below its caller, and a helper with several callers
 * may sit anywhere among them. The rule intentionally does not fix:
 * moving declarations can change evaluation order.
 */
export const preferStepdownFunctionOrder = createRule<[], MessageIds>({
  name: "prefer-stepdown-function-order",
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Keep exported functions and visible class methods before internal implementation detail, then keep direct callers before their local callees.",
      url: PRINCIPLE_URL.DISCIPLINE,
    },
    messages: {
      declarationOutOfStoryBand:
        "{{name}} belongs to the {{currentBand}} story band, which must precede an earlier {{previousBand}} declaration.",
      callerMustPrecedeCallee:
        "{{caller}} must precede its direct local callee {{callee}} in the {{band}} story band.",
      cyclicCallerMustPrecedeCallee:
        "{{caller}} and {{blocker}} form a declaration cycle that must precede their direct local callee {{callee}} in the {{band}} story band.",
    },
    schema: [],
    fixable: undefined,
    hasSuggestions: false,
  },
  defaultOptions: [],
  create(context) {
    const calls: TSESTree.CallExpression[] = [];
    const classBodies: TSESTree.ClassBody[] = [];
    return {
      CallExpression(node) {
        calls.push(node);
      },
      ClassBody(node) {
        classBodies.push(node);
      },
      "Program:exit"(program) {
        reportViolations(context, program, classBodies, calls);
      },
    };
  },
});

function reportViolations(
  context: Readonly<TSESLint.RuleContext<MessageIds, []>>,
  program: TSESTree.Program,
  classBodies: readonly TSESTree.ClassBody[],
  calls: readonly TSESTree.CallExpression[],
): void {
  const implementations = collectImplementations(program, classBodies);
  const belowCaller = collectCalleesBelowCaller(calls, implementations, context.sourceCode);
  reportBandViolations(context, groupByContainer(implementations), belowCaller);
  const byFunction = functionImplementations(implementations);
  for (const violation of collectViolatingEdges(calls, implementations, byFunction, context.sourceCode)) {
    reportEdgeViolation(context, violation);
  }
}

function reportEdgeViolation(
  context: Readonly<TSESLint.RuleContext<MessageIds, []>>,
  violation: Violation,
): void {
  const { edge, cycleBlocker } = violation;
  const shared = { caller: edge.caller.label, callee: edge.callee.label, band: edge.caller.bandName };
  if (cycleBlocker === null) {
    context.report({ node: edge.call, messageId: "callerMustPrecedeCallee", data: shared });
    return;
  }
  context.report({
    node: edge.call,
    messageId: "cyclicCallerMustPrecedeCallee",
    data: { ...shared, blocker: cycleBlocker.label },
  });
}

function functionImplementations(
  implementations: readonly Implementation[],
): WeakMap<FunctionImplementation, Implementation> {
  return new WeakMap(implementations.map((implementation) => [implementation.function, implementation]));
}

function reportBandViolations(
  context: Readonly<TSESLint.RuleContext<MessageIds, []>>,
  groups: ReadonlyMap<TSESTree.Program | TSESTree.ClassBody, readonly Implementation[]>,
  belowCaller: ReadonlySet<Implementation>,
): void {
  for (const members of groups.values()) {
    reportContainerBandViolations(context, members, belowCaller);
  }
}

function reportContainerBandViolations(
  context: Readonly<TSESLint.RuleContext<MessageIds, []>>,
  members: readonly Implementation[],
  belowCaller: ReadonlySet<Implementation>,
): void {
  let greatestBand: number | null = null;
  let greatestBandName: string | null = null;
  for (const member of members) {
    if (greatestBand !== null && member.band < greatestBand && greatestBandName !== null && !belowCaller.has(member)) {
      reportBandViolation(context, member, greatestBandName);
    }
    const nextGreatestBand = Math.max(greatestBand ?? member.band, member.band);
    if (nextGreatestBand !== greatestBand) {
      greatestBandName = member.bandName;
    }
    greatestBand = nextGreatestBand;
  }
}

function reportBandViolation(
  context: Readonly<TSESLint.RuleContext<MessageIds, []>>,
  member: Implementation,
  previousBand: string,
): void {
  context.report({
    node: diagnosticDeclaration(member),
    messageId: "declarationOutOfStoryBand",
    data: { name: member.label, currentBand: member.bandName, previousBand },
  });
}
