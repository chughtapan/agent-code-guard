/**
 * @file Effect control-flow sub-family registry.
 */

import { preferYieldOverSequencingCombinators } from "./prefer-yield-over-sequencing-combinators.js";

/**
 * Effect control-flow rules. Reports combinators whose only job is to
 * run one effect after another, which read better as `yield*` statements
 * in a generator.
 */
export const controlFlowRules = {
  "prefer-yield-over-sequencing-combinators": preferYieldOverSequencingCombinators,
} as const;
