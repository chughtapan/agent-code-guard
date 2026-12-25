/**
 * @file Indexes eligible top-level functions, function-valued `const`
 * declarations and undecorated class methods into exported/internal and
 * visibility bands for narrative-order analysis.
 */

import { AST_NODE_TYPES, type TSESTree } from "@typescript-eslint/utils";
import type { GraphOptions } from "./declaration-model.js";
import type { Container, Implementation } from "./stepdown-model.js";
import { constFunction, constProgram } from "./declaration-vertices.js";

const NO_CALLS: CallNames = { functionWrappers: new Set(), programConstructors: new Set() };

const EXPORTED_BAND = 0;

const INTERNAL_BAND = 1;

const CONSTRUCTOR_BAND = 0;

const PUBLIC_BAND = 1;

const PRIVATE_BAND = 2;

const DOT_ADDRESSABLE_NAME = /^[A-Za-z_$][A-Za-z0-9_$]*$/u;

/**
 * Collects the top-level functions and eligible class methods ordered within
 * their containing story bands.
 *
 * @param program Parsed source-file program.
 * @param classBodies Class bodies encountered in the source file.
 * @param calls Dotted names of the calls that make a `const` a function: the
 * wrappers whose first argument is the function, such as `Effect.fn`, and the
 * program constructors, such as `Effect.gen`.
 * @returns Indexed implementations from the program and its classes.
 */
export function collectImplementations(
  program: TSESTree.Program,
  classBodies: readonly TSESTree.ClassBody[],
  calls: CallNames = NO_CALLS,
): readonly Implementation[] {
  return [
    ...collectTopLevelImplementations(program, calls),
    ...classBodies.flatMap(collectClassImplementations),
  ];
}

/**
 * Groups implementations by their program or class-body container.
 *
 * @param implementations Implementations to group.
 * @returns Implementations keyed by their containing AST node.
 */
export function groupByContainer(
  implementations: readonly Implementation[],
): ReadonlyMap<Container, readonly Implementation[]> {
  const groups = new Map<Container, Implementation[]>();
  for (const implementation of implementations) {
    const group = groups.get(implementation.container);
    if (group === undefined) {
      groups.set(implementation.container, [implementation]);
    } else {
      group.push(implementation);
    }
  }
  return groups;
}

/**
 * Selects the most useful declaration node for an ordering diagnostic.
 *
 * @param implementation Implementation being reported.
 * @returns Named declaration node when available.
 */
export function diagnosticDeclaration(implementation: Implementation): TSESTree.Node {
  const { declaration } = implementation;
  if (declaration.type === AST_NODE_TYPES.MethodDefinition) {
    return declaration.key;
  }
  return declaration.id ?? declaration;
}

/** The call names that decide which `const` declarations are ordered as functions. */
type CallNames = Pick<GraphOptions, "functionWrappers" | "programConstructors">;

function collectTopLevelImplementations(
  program: TSESTree.Program,
  calls: CallNames,
): readonly Implementation[] {
  const exportedNames = exportedLocalNames(program);
  const candidates = program.body
    .flatMap((statement) => functionsInStatement(statement, calls))
    .map((declared) => topLevelImplementation(declared, program, exportedNames));
  return assignIndexes(candidates);
}

function topLevelImplementation(
  declared: TopLevelFunction,
  program: TSESTree.Program,
  exportedNames: ReadonlySet<string>,
): Omit<Implementation, "index"> {
  const exported = isExportedImplementation(declared, exportedNames);
  return {
    declaration: declared.declaration,
    function: declared.function,
    container: program,
    band: exported ? EXPORTED_BAND : INTERNAL_BAND,
    bandName: exported ? "exported" : "internal",
    label: declared.name ?? "default export",
    callableName: declared.name,
    isStatic: false,
  };
}

interface TopLevelFunction {
  readonly declaration: TSESTree.FunctionDeclaration | TSESTree.VariableDeclarator;
  readonly function: Implementation["function"];
  readonly name: string | null;
}

function isExportedImplementation(declared: TopLevelFunction, exportedNames: ReadonlySet<string>): boolean {
  return isDirectlyExported(declared.declaration) || (declared.name !== null && exportedNames.has(declared.name));
}

function functionsInStatement(
  statement: TSESTree.ProgramStatement,
  calls: CallNames,
): readonly TopLevelFunction[] {
  const declared = isExportDeclaration(statement) ? statement.declaration : statement;
  if (declared?.type === AST_NODE_TYPES.FunctionDeclaration) {
    return [{ declaration: declared, function: declared, name: declared.id?.name ?? null }];
  }
  return declared?.type === AST_NODE_TYPES.VariableDeclaration
    ? declared.declarations.flatMap((declarator) => constFunctionIn(declarator, calls))
    : [];
}

function constFunctionIn(
  declarator: TSESTree.VariableDeclarator,
  calls: CallNames,
): readonly TopLevelFunction[] {
  const bound = constFunction(declarator, calls.functionWrappers) ?? constProgram(declarator, calls.programConstructors);
  return bound === null || declarator.id.type !== AST_NODE_TYPES.Identifier
    ? []
    : [{ declaration: declarator, function: bound, name: declarator.id.name }];
}

function isExportDeclaration(
  statement: TSESTree.ProgramStatement,
): statement is TSESTree.ExportDefaultDeclaration | TSESTree.ExportNamedDeclaration {
  return (
    statement.type === AST_NODE_TYPES.ExportNamedDeclaration ||
    statement.type === AST_NODE_TYPES.ExportDefaultDeclaration
  );
}

function isDirectlyExported(declaration: TopLevelFunction["declaration"]): boolean {
  const statement = declaration.type === AST_NODE_TYPES.VariableDeclarator ? declaration.parent.parent : declaration.parent;
  return (
    statement.type === AST_NODE_TYPES.ExportNamedDeclaration ||
    statement.type === AST_NODE_TYPES.ExportDefaultDeclaration
  );
}

function exportedLocalNames(program: TSESTree.Program): ReadonlySet<string> {
  const names = new Set<string>();
  for (const statement of program.body) {
    addValueExports(names, statement);
  }
  return names;
}

function addValueExports(names: Set<string>, statement: TSESTree.ProgramStatement): void {
  if (statement.type !== AST_NODE_TYPES.ExportNamedDeclaration || statement.source !== null) {
    return;
  }
  // Local named exports are represented as ExportSpecifier nodes by the parser;
  // namespace exports always carry a source and returned above.
  const specifiers = (
    // Safe because source-less named exports contain only ExportSpecifier nodes.
    statement.specifiers as readonly TSESTree.ExportSpecifier[]
  );
  for (const specifier of specifiers) {
    if (statement.exportKind === "type" || specifier.exportKind === "type") {
      continue;
    }
    names.add(
      // Safe because a local ExportSpecifier names an in-file identifier binding.
      (specifier.local as TSESTree.Identifier).name,
    );
  }
}

function collectClassImplementations(classBody: TSESTree.ClassBody): readonly Implementation[] {
  const candidates = classBody.body.flatMap(classImplementation);
  return assignIndexes(candidates);
}

function classImplementation(
  member: TSESTree.ClassElement,
): ReadonlyArray<Omit<Implementation, "index">> {
  if (!isEligibleMethod(member)) {
    return [];
  }
  const band = methodBand(member);
  const method = member.kind === "method" ? methodName(member) : null;
  return [{
    declaration: member,
    function: member.value,
    container: member.parent,
    band,
    bandName: classBandName(band),
    label: methodLabel(member, method),
    callableName: method === null ? null : methodCallKey(member, method),
    isStatic: member.static,
  }];
}

function isEligibleMethod(
  member: TSESTree.ClassElement,
): member is TSESTree.MethodDefinition & { readonly value: TSESTree.FunctionExpression } {
  // ESTree's MethodDefinition node always owns a FunctionExpression; empty-body
  // signatures use a distinct TS node and are excluded by this discriminant.
  if (member.type !== AST_NODE_TYPES.MethodDefinition) {
    return false;
  }
  if (member.kind === "constructor") {
    return true;
  }
  return member.kind === "method" && member.decorators.length === 0;
}

function methodBand(member: TSESTree.MethodDefinition): number {
  if (member.kind === "constructor") {
    return CONSTRUCTOR_BAND;
  }
  if (member.accessibility === "private" || member.key.type === AST_NODE_TYPES.PrivateIdentifier) {
    return PRIVATE_BAND;
  }
  return PUBLIC_BAND;
}

function classBandName(band: number): string {
  if (band === CONSTRUCTOR_BAND) {
    return "constructor";
  }
  return band === PUBLIC_BAND ? "public/protected" : "private";
}

function methodName(member: TSESTree.MethodDefinition): string | null {
  if (member.computed) {
    return null;
  }
  if (member.key.type === AST_NODE_TYPES.Identifier || member.key.type === AST_NODE_TYPES.PrivateIdentifier) {
    return member.key.name;
  }
  // Stryker disable next-line ConditionalExpression: Equivalent mutant. Forcing this true admits
  // only numeric-literal keys, and no numeric literal stringifies to a dot-addressable name, so the
  // regex below rejects them either way. The check is here for the type narrowing, not for behavior.
  if (member.key.type === AST_NODE_TYPES.Literal && typeof member.key.value === "string") {
    return DOT_ADDRESSABLE_NAME.test(member.key.value) ? member.key.value : null;
  }
  return null;
}

function methodLabel(member: TSESTree.MethodDefinition, name: string | null): string {
  if (member.kind === "constructor") {
    return "constructor";
  }
  if (name !== null) {
    return name;
  }
  return member.computed ? "computed method" : "literal-key method";
}

function methodCallKey(member: TSESTree.MethodDefinition, name: string): string {
  return member.key.type === AST_NODE_TYPES.PrivateIdentifier ? `#${name}` : name;
}

function assignIndexes(
  candidates: ReadonlyArray<Omit<Implementation, "index">>,
): readonly Implementation[] {
  return candidates.map((candidate, index) => ({ ...candidate, index }));
}
