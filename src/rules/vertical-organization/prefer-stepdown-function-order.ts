/**
 * @file Enforces caller-before-callee narrative order within deterministic story bands.
 */

import type { TSESLint, TSESTree } from "@typescript-eslint/utils";
import type { FunctionImplementation, Implementation, Violation } from "./stepdown-model.js";
import { createRule } from "../utils/create-rule.js";
import { PRINCIPLE_URL } from "../utils/principles.js";
import { buildDeclarationGraph } from "./declaration-graph.js";
import { GRAPH_OPTION_PROPERTIES, graphOptions, type GraphRuleOptions } from "./declaration-options.js";
import { collectCallOrder } from "./stepdown-graph.js";
import {
  collectImplementations,
  diagnosticDeclaration,
  groupByContainer,
} from "./stepdown-implementations.js";
import { loadOrderOf } from "./stepdown-load-order.js";

/**
 * Enforces exported/internal and class visibility story bands before ordering
 * local callers above the functions they use within each band. A top-level
 * function is a `function` declaration or a `const` bound to a function. An
 * exported function that an earlier function uses may sit below its caller,
 * and a helper with several callers may sit anywhere among them. A `const`
 * function that module evaluation order needs above its caller or above an
 * export stays there. The rule intentionally does not fix: moving
 * declarations can change evaluation order.
 */
export const preferStepdownFunctionOrder = createRule<Options, MessageIds>({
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
    schema: [{ type: "object", properties: GRAPH_OPTION_PROPERTIES, additionalProperties: false }],
    fixable: undefined,
    hasSuggestions: false,
  },
  defaultOptions: [{}],
  create(context, [options]) {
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
        reportViolations(context, { program, classBodies, calls, options });
      },
    };
  },
});

type Options = readonly [GraphRuleOptions?];

type MessageIds = "declarationOutOfStoryBand" | "callerMustPrecedeCallee" | "cyclicCallerMustPrecedeCallee";

function reportViolations(context: StepdownContext, file: LintedFile): void {
  const wrappers = graphOptions(file.options);
  const loadOrder = loadOrderOf(buildDeclarationGraph(file.program, context.sourceCode, wrappers));
  const implementations = collectImplementations(file.program, file.classBodies, wrappers.functionWrappers);
  const byFunction = functionImplementations(implementations);
  const { violations, belowCaller } = collectCallOrder(file.calls, implementations, byFunction, context.sourceCode);
  reportBandViolations(context, groupByContainer(implementations), {
    belowCaller,
    heldAboveExports: loadOrder.heldAboveExports,
  });
  for (const violation of violations) {
    // The callee cannot move below the caller's whole component when evaluation order pins it above.
    if (!loadOrder.isHeldAbove(violation.edge.callee, violation.cycleBlocker ?? violation.edge.caller)) {
      reportEdgeViolation(context, violation);
    }
  }
}

type StepdownContext = Readonly<TSESLint.RuleContext<MessageIds, Options>>;

interface LintedFile {
  readonly program: TSESTree.Program;
  readonly classBodies: readonly TSESTree.ClassBody[];
  readonly calls: readonly TSESTree.CallExpression[];
  readonly options: Options[0];
}

function reportEdgeViolation(
  context: StepdownContext,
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
  context: StepdownContext,
  groups: ReadonlyMap<TSESTree.Program | TSESTree.ClassBody, readonly Implementation[]>,
  allowances: BandAllowances,
): void {
  for (const members of groups.values()) {
    // A function held above an export is where it has to be, so it starts no internal band.
    const banded = members.filter((member) => !allowances.heldAboveExports.has(member.declaration));
    reportContainerBandViolations(context, banded, allowances.belowCaller);
  }
}

/** The declarations that may sit outside their story band. */
interface BandAllowances {
  /** Exported functions that an earlier function uses. */
  readonly belowCaller: ReadonlySet<Implementation>;
  /** Declarations that an export below them evaluates at load, internal `const` functions among them. */
  readonly heldAboveExports: ReadonlySet<TSESTree.Node>;
}

function reportContainerBandViolations(
  context: StepdownContext,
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
  context: StepdownContext,
  member: Implementation,
  previousBand: string,
): void {
  context.report({
    node: diagnosticDeclaration(member),
    messageId: "declarationOutOfStoryBand",
    data: { name: member.label, currentBand: member.bandName, previousBand },
  });
}
