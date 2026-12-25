/**
 * @file Manual-algebra detection. Surface-analysis predicates that
 * decide whether an object, class, or factory function reimplements a
 * `Result` / `Option` / `Brand` algebra by hand instead of using
 * Effect's `Either`, `Option`, or `Brand.nominal`.
 */

import type { TSESTree } from "@typescript-eslint/utils";
import { isTaggedErrorSurface, isTransportDataSurface } from "./exclusions.js";
import {
  hasKeyPair,
  hasLiteralPair,
  hasNormalized,
  normalize,
  type Surface,
  surfaceFromNode,
} from "./surface.js";

/**
 * One manual-algebra detection. Reported to the rule consumer so it can
 * emit the appropriate diagnostic.
 */
export interface ManualAlgebraMatch {
  /** Algebra kind that was detected on the surface. */
  readonly kind: ManualAlgebraKind;
  /** Display name of the detected construct (or `(anonymous)`). */
  readonly displayName: string;
  /** Rule message id corresponding to this kind. */
  readonly messageId: "manualResult" | "manualOption" | "manualBrand";
  /** AST node to attach the diagnostic to. */
  readonly node: TSESTree.Node;
}

type ManualAlgebraKind = "result" | "option" | "brand";

const SOME_OPTION_NAMES = new Set(["some", "present"]);
/**
 * Whether `node` looks like a transport-data shape (request, response,
 * DTO, etc.) that should not be flagged as a manual algebra.
 * @param node The AST node to inspect.
 * @returns `true` when the surface matches the transport-data
 * exclusion.
 */
export function isTransportDataShape(node: TSESTree.Node): boolean {
  const surface = surfaceFromNode(node);
  return surface === null ? false : isTransportDataSurface(surface);
}

/**
 * Whether `node` is a tagged-error-shaped construct (so it should not
 * be confused with a manual Result/Option algebra).
 * @param node The AST node to inspect.
 * @returns `true` when the surface looks like a tagged error.
 */
export function isTaggedErrorCollision(node: TSESTree.Node): boolean {
  const surface = surfaceFromNode(node);
  return surface === null ? false : isTaggedErrorSurface(surface);
}

/**
 * Try to match `node` as a hand-rolled `Result` / `Either` algebra.
 * @param node The AST node to inspect.
 * @returns A match record describing the detection, or `null` when no
 * manual Result-shaped construct was found.
 */
export function findManualResultMatch(node: TSESTree.Node): ManualAlgebraMatch | null {
  const surface = surfaceFromNode(node);
  if (surface === null) {
    return null;
  }
  if (isExcludedSurface(surface)) {
    return null;
  }
  if (!hasResultFunctionEvidence(surface)) {
    return null;
  }
  if (!hasResultReusableSignal(surface)) {
    return null;
  }
  return match(surface, "result", "manualResult");
}

/**
 * Try to match `node` as a hand-rolled `Option` / `Maybe` algebra.
 * @param node The AST node to inspect.
 * @returns A match record describing the detection, or `null` when no
 * manual Option-shaped construct was found.
 */
export function findManualOptionMatch(node: TSESTree.Node): ManualAlgebraMatch | null {
  const surface = surfaceFromNode(node);
  if (surface === null) {
    return null;
  }
  if (isExcludedSurface(surface)) {
    return null;
  }
  if (!hasOptionFunctionEvidence(surface)) {
    return null;
  }
  if (!hasOptionReusableSignal(surface)) {
    return null;
  }
  return match(surface, "option", "manualOption");
}

/**
 * Try to match `node` as a hand-rolled nominal brand (intersection
 * with `{ readonly __brand: ... }` and friends).
 * @param node The AST node to inspect.
 * @returns A match record describing the detection, or `null` when no
 * brand marker was found.
 */
export function findManualBrandMatch(node: TSESTree.Node): ManualAlgebraMatch | null {
  const surface = surfaceFromNode(node);
  if (surface === null) {
    return null;
  }
  if (isExcludedSurface(surface)) {
    return null;
  }
  if (hasBrandMarker(surface)) {
    return match(surface, "brand", "manualBrand");
  }
  return null;
}

function isExcludedSurface(surface: Surface): boolean {
  return isTransportDataSurface(surface) || isTaggedErrorSurface(surface);
}

function match(
  surface: Surface,
  kind: ManualAlgebraKind,
  messageId: ManualAlgebraMatch["messageId"],
): ManualAlgebraMatch {
  return {
    kind,
    messageId,
    node: surface.node,
    displayName: surface.displayName ?? "(anonymous)",
  };
}

function hasResultFunctionEvidence(surface: Surface): boolean {
  if (surface.kind !== "function") {
    return hasResultBranchPair(surface);
  }
  const name = getNormalizedDisplayName(surface);
  if (name === null) {
    return false;
  }
  const evidence = RESULT_FUNCTION_EVIDENCE.get(name);
  if (evidence !== undefined) {
    return evidence(surface);
  }
  if (SOME_RESULT_NAMES.has(name)) {
    return hasSurfaceKeyOrLiteral(surface, name);
  }
  return hasResultBranchPair(surface);
}

const SOME_RESULT_NAMES = new Set(["left", "right", "success", "failure"]);

const RESULT_FUNCTION_EVIDENCE = new Map<string, (surface: Surface) => boolean>([
  ["ok", hasOkFunctionEvidence],
  ["err", hasErrorFunctionEvidence],
  ["error", hasErrorFunctionEvidence],
  ["isok", (surface) => hasKeys(surface, ["ok"])],
  ["iserr", hasErrorFunctionEvidence],
  ["isleft", hasNamedResultBranchEvidence("left")],
  ["isright", hasNamedResultBranchEvidence("right")],
  ["issuccess", hasNamedResultBranchEvidence("success")],
  ["isfailure", hasNamedResultBranchEvidence("failure")],
]);

function hasOptionFunctionEvidence(surface: Surface): boolean {
  if (surface.kind !== "function") {
    return hasOptionBranchPair(surface);
  }
  const name = getNormalizedDisplayName(surface);
  if (name === null) {
    return false;
  }
  const evidence = OPTION_FUNCTION_EVIDENCE.get(name);
  if (evidence !== undefined) {
    return evidence(surface);
  }
  return hasOptionBranchPair(surface);
}

const NONE_OPTION_NAMES = new Set(["none", "absent"]);

const OPTION_FUNCTION_EVIDENCE = new Map<string, (surface: Surface) => boolean>([
  ["some", hasSomeOptionEvidence],
  ["present", hasSomeOptionEvidence],
  ["issome", hasSomeOptionEvidence],
  ["hasvalue", hasSomeOptionEvidence],
  ["none", hasNoneOptionEvidence],
  ["absent", hasNoneOptionEvidence],
  ["isnone", (surface) => hasTaggedLiterals(surface, NONE_OPTION_NAMES)],
]);

function hasResultReusableSignal(surface: Surface): boolean {
  return (
    displayNameLooksResultLike(surface) ||
    hasNormalizedDisplayName(surface, RESULT_FUNCTION_NAMES) ||
    hasNormalized(surface.keys, RESULT_HELPERS)
  );
}

const RESULT_HELPERS = new Set([
  "match",
  "map",
  "maperror",
  "flatmap",
  "andthen",
  "fold",
  "unwrapor",
  "isok",
  "iserr",
  "isleft",
  "isright",
  "issuccess",
  "isfailure",
]);

const RESULT_FUNCTION_NAMES = new Set([
  "ok",
  "err",
  "error",
  "left",
  "right",
  "success",
  "failure",
  ...RESULT_HELPERS,
]);

function hasOptionReusableSignal(surface: Surface): boolean {
  return (
    displayNameLooksOptionLike(surface) ||
    hasNormalizedDisplayName(surface, OPTION_FUNCTION_NAMES) ||
    hasNormalized(surface.keys, OPTION_HELPERS)
  );
}

const OPTION_HELPERS = new Set([
  "match",
  "map",
  "flatmap",
  "fold",
  "getorelse",
  "unwrapor",
  "issome",
  "isnone",
  "hasvalue",
]);

const OPTION_FUNCTION_NAMES = new Set(["some", "none", "present", "absent", ...OPTION_HELPERS]);

function hasBrandMarker(surface: Surface): boolean {
  return (
    hasKeys(surface, BRAND_MARKERS) ||
    (surface.displayName !== null &&
      hasKeys(surface, ["brand"]) &&
      hasNormalized(surface.stringLiterals, [surface.displayName]))
  );
}

const BRAND_MARKERS = new Set(["__brand", "_brand"]);

function hasOkFunctionEvidence(surface: Surface): boolean {
  return (
    hasKeys(surface, ["ok"]) && (hasKeys(surface, ["value"]) || hasBooleanLiteral(surface, "true"))
  );
}

function hasErrorFunctionEvidence(surface: Surface): boolean {
  return (
    hasKeys(surface, ["error", "err"]) ||
    (hasKeys(surface, ["ok"]) && hasBooleanLiteral(surface, "false"))
  );
}

function hasNamedResultBranchEvidence(name: string): (surface: Surface) => boolean {
  return (surface) => hasSurfaceKeyOrLiteral(surface, name);
}

function hasSomeOptionEvidence(surface: Surface): boolean {
  return hasTaggedLiterals(surface, SOME_OPTION_NAMES) || hasKeys(surface, ["value"]);
}

function hasNoneOptionEvidence(surface: Surface): boolean {
  return hasTaggedLiterals(surface, NONE_OPTION_NAMES) || hasKeys(surface, NONE_OPTION_NAMES);
}

function displayNameLooksResultLike(surface: Surface): boolean {
  return surface.displayName !== null && looksResultLikeName(surface.displayName);
}

function displayNameLooksOptionLike(surface: Surface): boolean {
  return surface.displayName !== null && looksOptionLikeName(surface.displayName);
}

function hasNormalizedDisplayName(surface: Surface, candidates: ReadonlySet<string>): boolean {
  const name = getNormalizedDisplayName(surface);
  return name !== null && candidates.has(name);
}

function hasResultBranchPair(surface: Surface): boolean {
  if (
    hasNormalized(surface.keys, ["ok"]) &&
    (hasNormalized(surface.keys, ["error", "err"]) || hasNormalized(surface.keys, ["value"]))
  ) {
    return true;
  }
  return RESULT_LITERAL_PAIRS.some(
    ([left, right]) => hasKeyPair(surface, left, right) || hasLiteralPair(surface, left, right),
  );
}

const RESULT_LITERAL_PAIRS = [
  ["ok", "err"],
  ["ok", "error"],
  ["success", "failure"],
  ["left", "right"],
] as const;

function hasOptionBranchPair(surface: Surface): boolean {
  if (
    surface.hasTagKey &&
    OPTION_LITERAL_PAIRS.some(([left, right]) => hasLiteralPair(surface, left, right))
  ) {
    return true;
  }
  return OPTION_LITERAL_PAIRS.some(([left, right]) => hasKeyPair(surface, left, right));
}

const OPTION_LITERAL_PAIRS = [
  ["some", "none"],
  ["present", "absent"],
] as const;

function hasSurfaceKeyOrLiteral(surface: Surface, name: string): boolean {
  return hasKeys(surface, [name]) || hasNormalized(surface.stringLiterals, [name]);
}

function hasTaggedLiterals(surface: Surface, candidates: Iterable<string>): boolean {
  return surface.hasTagKey && hasNormalized(surface.stringLiterals, candidates);
}

function getNormalizedDisplayName(surface: Surface): string | null {
  return surface.displayName === null ? null : normalize(surface.displayName);
}

function looksResultLikeName(name: string): boolean {
  return typeof name === "string" && RESULT_NAME_RE.test(name);
}

const RESULT_NAME_RE = /(Result|Either|Outcome|Try)$/;

function looksOptionLikeName(name: string): boolean {
  return typeof name === "string" && OPTION_NAME_RE.test(name);
}

const OPTION_NAME_RE = /(Option|Maybe)$/;

function hasKeys(surface: Surface, candidates: Iterable<string>): boolean {
  return hasNormalized(surface.keys, candidates);
}

function hasBooleanLiteral(surface: Surface, candidate: "true" | "false"): boolean {
  return surface.booleanLiterals.has(candidate);
}
