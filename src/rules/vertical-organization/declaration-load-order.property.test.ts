/**
 * @file Checks on generated modules that moving a value the declaration graph
 * leaves free to directly below its first user never makes the module throw
 * while it loads.
 */

import * as fc from "fast-check";
import { expect, it } from "vitest";
import { declarationOrderReports, movedBelow } from "./test-support/declaration-order.js";
import { loads, moduleArbitrary, positionOf, statementsOf } from "./test-support/generated-modules.js";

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

it("Property: generated modules exercise both free and held values", () => {
  const sample = fc.sample(moduleArbitrary, { numRuns: 300, seed: 7 }).map(statementsOf).filter(loads);
  const reported = sample.filter((statements) => declarationOrderReports(statements.join("\n")).length > 0);

  expect(sample.length).toBeGreaterThan(MINIMUM_SAMPLE);
  expect(reported.length).toBeGreaterThan(MINIMUM_SAMPLE);
  expect(sample.length - reported.length).toBeGreaterThan(MINIMUM_SAMPLE);
});

const MINIMUM_SAMPLE = 20;
