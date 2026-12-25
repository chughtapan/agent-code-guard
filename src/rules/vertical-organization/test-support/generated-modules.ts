/**
 * @file Generates small modules of declarations that name one another in every
 * form the declaration graph classifies, and evaluates them with the temporal
 * dead zone and hoisting a module has.
 */

import * as fc from "fast-check";
import vm from "node:vm";
import { EFFECT_STAND_IN_SOURCE } from "./declaration-order.js";

// `value`, `iife`, `run` and `static` evaluate what they name at load. `function` is
// hoisted; `arrow`, `fn`, `plain`, `kept` and `method` defer their body; `gen` defers a callback.
const FORMS = [
  "value", "iife", "run", "static", "function", "arrow", "fn", "plain", "kept", "gen", "method",
] as const;

// How a declaration evaluates what it calls: as it is, through `Effect.runSync`, or through a local runner.
const RUNNERS = ["none", "direct", "local"] as const;

const MAXIMUM_DECLARATIONS = 6;

/** Declarations that name one another, in an arbitrary order. */
export const moduleArbitrary: fc.Arbitrary<readonly Declaration[]> = fc.array(
  fc.record({
    form: fc.constantFrom(...FORMS),
    uses: fc.uniqueArray(fc.nat({ max: MAXIMUM_DECLARATIONS - 1 }), { minLength: 1, maxLength: 2 }),
    runs: fc.constantFrom(...RUNNERS),
    rank: fc.nat({ max: MAXIMUM_DECLARATIONS }),
  }),
  { minLength: 2, maxLength: MAXIMUM_DECLARATIONS },
);

/** One generated declaration and the declarations it names. */
export interface Declaration {
  readonly form: Form;
  /** Indexes of the declarations this one names. */
  readonly uses: readonly number[];
  readonly runs: (typeof RUNNERS)[number];
  /** A declaration calls only declarations of a higher rank, so no chain of calls recurses. */
  readonly rank: number;
}

type Form = (typeof FORMS)[number];

const LOCAL_RUNNER = "function execute(effect) { return Effect.runSync(effect); }";

const STATEMENT_BY_FORM: Readonly<Record<Form, (name: string, body: string) => string>> = {
  value: (name, body) => `const ${name} = ${body};`,
  iife: (name, body) => `const ${name} = (() => ${body})();`,
  run: (name, body) => `const ${name} = Effect.runSync(Effect.gen(function* () { return ${body}; }));`,
  static: (name, body) => `class ${name} { static read() { return ${body}; } static value = this.read(); }`,
  function: (name, body) => `function ${name}() { return ${body}; }`,
  arrow: (name, body) => `const ${name} = () => ${body};`,
  fn: (name, body) => `const ${name} = Effect.fn(function* () { return ${body}; });`,
  plain: (name, body) => `const ${name} = Effect.fn(() => ${body});`,
  kept: (name, body) => `const ${name} = { call: Effect.fn(() => ${body}) };`,
  gen: (name, body) => `const ${name} = Effect.gen(function* () { return ${body}; });`,
  method: (name, body) => `class ${name} { read() { return ${body}; } }`,
};

// How to run the body of each form that defers it: by a call, by a member call or, for `gen`, by a runner.
const EVALUATION_BY_FORM: Readonly<Partial<Record<Form, (name: string) => string>>> = {
  function: (name) => `${name}()`,
  arrow: (name) => `${name}()`,
  fn: (name) => `${name}()`,
  plain: (name) => `${name}()`,
  kept: (name) => `${name}.call()`,
  gen: (name) => name,
  method: (name) => `new ${name}().read()`,
};

const RUN_BY_RUNNER: Readonly<Record<Declaration["runs"], (evaluated: string) => string>> = {
  none: (evaluated) => evaluated,
  direct: (evaluated) => `Effect.runSync(${evaluated})`,
  local: (evaluated) => `execute(${evaluated})`,
};

const DECLARED_NAME = /^(?:const|class|function) (\w+)/u;

/**
 * Renders generated declarations as module statements, followed by a local effect runner.
 *
 * @param declarations Generated declarations, named `v0`, `v1` and so on by position.
 * @returns One statement per declaration, in order.
 */
export function statementsOf(declarations: readonly Declaration[]): readonly string[] {
  return [...declarations.map((declaration, index) => statementOf(declaration, index, declarations)), LOCAL_RUNNER];
}

/**
 * Tests whether statements evaluate without throwing. They run inside a
 * function of a fresh context, where `const`, `class` and `function`
 * declarations have the temporal dead zone and hoisting they have in a module.
 *
 * @param statements Module statements, in order.
 * @returns Whether every statement was evaluated.
 */
export function loads(statements: readonly string[]): boolean {
  const body = [EFFECT_STAND_IN_SOURCE, ...statements].join("\n");
  // eslint-disable-next-line sonarjs/code-eval -- the generated module is built from fixed templates in this file and runs in an empty context
  const script = new vm.Script(`(() => { try {\n${body}\nreturn true; } catch { return false; } })()`);
  return script.runInNewContext({}) === true;
}

/**
 * Finds the statement that declares a name.
 *
 * @param statements Module statements, in order.
 * @param name Declared name to find.
 * @returns Index of the declaring statement.
 */
export function positionOf(statements: readonly string[], name: string): number {
  return statements.findIndex((statement) => DECLARED_NAME.exec(statement)?.[1] === name);
}

function statementOf(declaration: Declaration, index: number, all: readonly Declaration[]): string {
  const body = `[${usesOf(declaration, index, all).join(", ")}]`;
  return STATEMENT_BY_FORM[declaration.form](`v${String(index)}`, body);
}

function usesOf(declaration: Declaration, index: number, all: readonly Declaration[]): readonly string[] {
  return declaration.uses
    .filter((used) => used < all.length && used !== index)
    .map((used) => useOf(declaration, `v${String(used)}`, all[used]));
}

function useOf(declaration: Declaration, name: string, used: Declaration): string {
  const evaluated = used.rank <= declaration.rank ? undefined : EVALUATION_BY_FORM[used.form]?.(name);
  return evaluated === undefined ? name : RUN_BY_RUNNER[declaration.runs](evaluated);
}
