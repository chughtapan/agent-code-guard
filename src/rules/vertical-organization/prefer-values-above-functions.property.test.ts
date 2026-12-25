/**
 * @file Checks on generated modules that moving a value
 * prefer-values-above-functions reports to directly above the function or
 * class it names never makes the module throw while it loads.
 */

import * as fc from "fast-check";
import { expect, it } from "vitest";
import { movedAbove, valuePlacementReports } from "./test-support/declaration-order.js";
import { loads, moduleArbitrary, positionOf, statementsOf } from "./test-support/generated-modules.js";

it("Property: a module that loads still loads after each reported move, until nothing is reported", () => {
  fc.assert(
    fc.property(moduleArbitrary, (declarations) => {
      let statements = statementsOf(declarations);
      fc.pre(loads(statements));
      for (let moves = 0; moves <= declarations.length ** 2; moves += 1) {
        const [report] = valuePlacementReports(statements.join("\n"));
        if (report === undefined) {
          return;
        }
        statements = movedAbove(statements, positionOf(statements, report.name), positionOf(statements, report.above));
        expect(loads(statements), statements.join("\n")).toBe(true);
      }
      expect.unreachable(`reports never settled:\n${statements.join("\n")}`);
    }),
    { numRuns: 1000 },
  );
});

it("Property: generated modules exercise both reported and held values", () => {
  const sample = fc.sample(moduleArbitrary, { numRuns: 600, seed: 7 }).map(statementsOf).filter(loads);
  const reported = sample.filter((statements) => valuePlacementReports(statements.join("\n")).length > 0);
  const settled = sample.filter((statements) => isBelowFunction(statements) && valuePlacementReports(statements.join("\n")).length === 0);

  expect(sample.length).toBeGreaterThan(MINIMUM_SAMPLE);
  expect(reported.length).toBeGreaterThan(MINIMUM_SAMPLE);
  expect(settled.length).toBeGreaterThan(MINIMUM_SAMPLE);
});

const MINIMUM_SAMPLE = 20;

const CONST_FUNCTION = /^const \w+ = (?:\(\) =>|Effect\.fn\()/u;

const VALUE = /^const \w+ = (?:\[|\(\(\) =>|Effect\.runSync|\{|Effect\.gen)/u;

// Whether some value sits below a const function, where only a load need can keep it.
function isBelowFunction(statements: readonly string[]): boolean {
  const firstFunction = statements.findIndex((statement) => CONST_FUNCTION.test(statement));
  return firstFunction !== -1 && statements.slice(firstFunction + 1).some((statement) => VALUE.test(statement));
}
