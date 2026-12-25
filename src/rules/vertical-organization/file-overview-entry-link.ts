/**
 * @file Checks that a file overview names where to start reading: an inline
 * link to a declaration the file exports.
 */

import type { TSESLint, TSESTree } from "@typescript-eslint/utils";
import type { ParsedJsdocBlock } from "./jsdoc-fragments.js";
import { graphOptions } from "./declaration-options.js";
import { collectVertices } from "./declaration-vertices.js";

// The first name of the link target, so `{@link Service.run}` names `Service`.
// A link may continue on the next comment line, behind that line's `*`.
const INLINE_LINK = /\{@link(?:code|plain)?[\s*]+([A-Za-z_$][\w$]*)/gu;

/**
 * Tests whether a file that exports a named local declaration has an overview
 * with no inline `{@link Name}`, `{@linkcode Name}` or `{@linkplain Name}` to
 * one of them. A file that exports no named declaration of its own, such as a
 * script, a test or a barrel of re-exports, has no entry point to name.
 *
 * @param overview Canonical `@file` block of the file.
 * @param program Parsed source-file program.
 * @param sourceCode ESLint source and scope model.
 * @returns Whether the overview should link an exported declaration and does not.
 */
export function missesEntryLink(
  overview: ParsedJsdocBlock,
  program: TSESTree.Program,
  sourceCode: Readonly<TSESLint.SourceCode>,
): boolean {
  const exported = exportedDeclarationNames(program, sourceCode);
  if (exported.size === 0) {
    return false;
  }
  const text = sourceCode.text.slice(overview.token.range[0], overview.token.range[1]);
  return ![...text.matchAll(INLINE_LINK)].some((link) => exported.has(link[1]));
}

// A declaration is exported directly, by an `export { }` specifier, or as the default.
function exportedDeclarationNames(
  program: TSESTree.Program,
  sourceCode: Readonly<TSESLint.SourceCode>,
): ReadonlySet<string> {
  const { vertices } = collectVertices(program, sourceCode, graphOptions());
  return new Set(vertices.flatMap((vertex) => vertex.exported ? vertex.names : []));
}
