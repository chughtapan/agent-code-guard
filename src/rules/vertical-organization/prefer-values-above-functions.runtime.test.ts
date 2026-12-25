/**
 * @file Proves under real Node module evaluation that each value
 * prefer-values-above-functions leaves below a function fails to load, or
 * computes another result, once it moves above that function, and that each
 * value it reports computes the same result at the top.
 */

import { describe, expect, it } from "vitest";
import { loadStatements, movedAbove, valuePlacementReports } from "./test-support/declaration-order.js";
import {
  EFFECT_FIXTURES,
  HELD_FIXTURES,
  type PlacementFixture,
  REPORTED_FIXTURES,
} from "./test-support/value-placement-fixtures.js";

describe("values the rule leaves below a const function or a class", { timeout: 30_000 }, () => {
  it.each(HELD_FIXTURES)("$name: loads as written and is not reported", (fixture) => {
    expect(reportsAbout(fixture, fixture.statements)).toEqual([]);
    expect(loadStatements(fixture.statements)).toEqual([`result ${fixture.result}`]);
  });

  it.each(HELD_FIXTURES)("$name: throws when moved above the function", (fixture) => {
    const moved = movedAbove(fixture.statements, fixture.value, fixture.above);

    expect(() => loadStatements(moved)).toThrow(/ReferenceError: Cannot access '\w+' before initialization/u);
  });
});

describe("values the rule leaves below a statement run for its effect", { timeout: 30_000 }, () => {
  it.each(EFFECT_FIXTURES)("$name: is not reported, and computes another result when moved above", (fixture) => {
    const moved = movedAbove(fixture.statements, fixture.value, fixture.above);

    expect(reportsAbout(fixture, fixture.statements)).toEqual([]);
    expect(loadStatements(fixture.statements)).toEqual([`result ${fixture.result}`]);
    expect(loadStatements(moved)).toEqual([`result ${fixture.movedResult}`]);
  });
});

describe("values the rule reports", { timeout: 30_000 }, () => {
  it.each(REPORTED_FIXTURES)("$name: is reported with the declaration it sits below", (fixture) => {
    expect(reportsAbout(fixture, fixture.statements)).toEqual([{ name: fixture.reported, above: fixture.named }]);
    expect(nameAt(fixture)).toBe(fixture.reported);
  });

  it.each(REPORTED_FIXTURES)("$name: computes the same result once moved above", (fixture) => {
    const moved = movedAbove(fixture.statements, fixture.value, fixture.above);

    expect(loadStatements(fixture.statements)).toEqual([`result ${fixture.result}`]);
    expect(loadStatements(moved)).toEqual([`result ${fixture.result}`]);
    expect(reportsAbout(fixture, moved)).toEqual([]);
  });
});

const DECLARED_NAME = /^(?:export )?(?:const|let) (\w+)/u;

// What the rule says about the fixture's value; the exported result is a value of its own.
function reportsAbout(fixture: PlacementFixture, statements: readonly string[]) {
  return valuePlacementReports(statements.join("\n"), fixture.options).filter((report) => report.name === nameAt(fixture));
}

function nameAt(fixture: PlacementFixture): string {
  const match = DECLARED_NAME.exec(fixture.statements[fixture.value]);
  return match === null ? "" : match[1];
}
