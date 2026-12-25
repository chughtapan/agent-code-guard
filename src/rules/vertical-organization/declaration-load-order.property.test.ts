/**
 * @file Checks on generated modules that moving a declaration
 * prefer-declaration-below-first-use reports to directly below its first user
 * never makes the module throw while it loads.
 */

import * as fc from "fast-check";
import vm from "node:vm";
import { expect, it } from "vitest";
import {
  declarationOrderReports,
  EFFECT_STAND_IN_SOURCE,
  movedBelow,
} from "./test-support/declaration-order.js";

it("Property: a module that loads still loads after each reported move, until nothing is reported", () => {
  fc.assert(
    fc.property(moduleArbitrary, (declarations) => {
      let statements = statementsOf(declarations);
      fc.pre(loads(statements));
      for (let moves = 0; moves <= declarations.length ** 2; moves += 1) {
        const [report] = declarationOrderReports(statements.join("\n"));
        if (report === undefined) {
          return;
        }
        statements = movedBelow(statements, positionOf(statements, report.name), positionOf(statements, report.user));
        expect(loads(statements), statements.join("\n")).toBe(true);
      }
      expect.unreachable(`reports never settled:\n${statements.join("\n")}`);
    }),
    { numRuns: 1000 },
  );
});

it("Property: generated modules exercise both reported and forced declarations", () => {
  const sample = fc.sample(moduleArbitrary, { numRuns: 300, seed: 7 }).map(statementsOf).filter(loads);
  const reported = sample.filter((statements) => declarationOrderReports(statements.join("\n")).length > 0);

  expect(sample.length).toBeGreaterThan(MINIMUM_SAMPLE);
  expect(reported.length).toBeGreaterThan(MINIMUM_SAMPLE);
  expect(sample.length - reported.length).toBeGreaterThan(MINIMUM_SAMPLE);
});

const MINIMUM_SAMPLE = 20;

// `value`, `iife`, `run` and `static` evaluate what they name at load. `function` is
// hoisted; `arrow`, `fn`, `plain`, `kept` and `method` defer their body; `gen` defers a callback.
const FORMS = [
  "value", "iife", "run", "static", "function", "arrow", "fn", "plain", "kept", "gen", "method",
] as const;

// How a declaration evaluates what it calls: as it is, through `Effect.runSync`, or through a local runner.
const RUNNERS = ["none", "direct", "local"] as const;

const MAXIMUM_DECLARATIONS = 6;

const moduleArbitrary: fc.Arbitrary<readonly Declaration[]> = fc.array(
  fc.record({
    form: fc.constantFrom(...FORMS),
    uses: fc.uniqueArray(fc.nat({ max: MAXIMUM_DECLARATIONS - 1 }), { minLength: 1, maxLength: 2 }),
    runs: fc.constantFrom(...RUNNERS),
    rank: fc.nat({ max: MAXIMUM_DECLARATIONS }),
  }),
  { minLength: 2, maxLength: MAXIMUM_DECLARATIONS },
);

interface Declaration {
  readonly form: Form;
  /** Indexes of the declarations this one names. */
  readonly uses: readonly number[];
  readonly runs: (typeof RUNNERS)[number];
  /** A declaration calls only declarations of a higher rank, so no chain of calls recurses. */
  readonly rank: number;
}

type Form = (typeof FORMS)[number];

function statementsOf(declarations: readonly Declaration[]): readonly string[] {
  return [...declarations.map((declaration, index) => statementOf(declaration, index, declarations)), LOCAL_RUNNER];
}

const LOCAL_RUNNER = "function execute(effect) { return Effect.runSync(effect); }";

function statementOf(declaration: Declaration, index: number, all: readonly Declaration[]): string {
  const body = `[${usesOf(declaration, index, all).join(", ")}]`;
  return STATEMENT_BY_FORM[declaration.form](`v${String(index)}`, body);
}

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

function usesOf(declaration: Declaration, index: number, all: readonly Declaration[]): readonly string[] {
  return declaration.uses
    .filter((used) => used < all.length && used !== index)
    .map((used) => useOf(declaration, `v${String(used)}`, all[used]));
}

function useOf(declaration: Declaration, name: string, used: Declaration): string {
  const evaluated = used.rank <= declaration.rank ? undefined : EVALUATION_BY_FORM[used.form]?.(name);
  return evaluated === undefined ? name : RUN_BY_RUNNER[declaration.runs](evaluated);
}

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

// The statements run inside a function of a fresh context, where `const`, `class` and
// `function` declarations have the temporal dead zone and hoisting they have in a module.
function loads(statements: readonly string[]): boolean {
  const body = [EFFECT_STAND_IN_SOURCE, ...statements].join("\n");
  // eslint-disable-next-line sonarjs/code-eval -- the generated module is built from fixed templates in this file and runs in an empty context
  const script = new vm.Script(`(() => { try {\n${body}\nreturn true; } catch { return false; } })()`);
  return script.runInNewContext({}) === true;
}

function positionOf(statements: readonly string[], name: string): number {
  return statements.findIndex((statement) => DECLARED_NAME.exec(statement)?.[1] === name);
}

const DECLARED_NAME = /^(?:const|class|function) (\w+)/u;
