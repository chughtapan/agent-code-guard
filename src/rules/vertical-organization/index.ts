/**
 * @file Vertical-organization rule registry. Exposes the five public,
 * non-fixing navigation rules through one plugin-facing family map.
 */

import { noVacuousJsdoc } from "./no-vacuous-jsdoc.js";
import { preferStepdownFunctionOrder } from "./prefer-stepdown-function-order.js";
import { preferTypeBelowFirstUse } from "./prefer-type-below-first-use.js";
import { preferValuesAboveFunctions } from "./prefer-values-above-functions.js";
import { requireStableFileShell } from "./require-stable-file-shell.js";

/** Public vertical-organization rules, enabled at `error` by the `recommended` and `strict` presets. */
export const verticalOrganizationRules = {
  "no-vacuous-jsdoc": noVacuousJsdoc,
  "require-stable-file-shell": requireStableFileShell,
  "prefer-stepdown-function-order": preferStepdownFunctionOrder,
  "prefer-values-above-functions": preferValuesAboveFunctions,
  "prefer-type-below-first-use": preferTypeBelowFirstUse,
} as const;
