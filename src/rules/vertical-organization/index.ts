/**
 * @file Vertical-organization rule registry. Exposes the four public,
 * non-fixing navigation rules through one plugin-facing family map.
 */

import { noVacuousJsdoc } from "./no-vacuous-jsdoc.js";
import { preferDeclarationBelowFirstUse } from "./prefer-declaration-below-first-use.js";
import { preferStepdownFunctionOrder } from "./prefer-stepdown-function-order.js";
import { requireStableFileShell } from "./require-stable-file-shell.js";

/** Public vertical-organization rules, enabled at `error` by the `recommended` and `strict` presets. */
export const verticalOrganizationRules = {
  "no-vacuous-jsdoc": noVacuousJsdoc,
  "require-stable-file-shell": requireStableFileShell,
  "prefer-stepdown-function-order": preferStepdownFunctionOrder,
  "prefer-declaration-below-first-use": preferDeclarationBelowFirstUse,
} as const;
