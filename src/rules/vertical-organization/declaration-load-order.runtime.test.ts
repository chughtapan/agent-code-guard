/**
 * @file Proves under real Node module evaluation that each layout
 * prefer-declaration-below-first-use leaves alone fails to load once the
 * dependency moves below its dependent or computes another result once it
 * moves below a statement run for its effect, and that each reported
 * declaration still loads once it moves below its first user.
 */

import { describe, expect, it } from "vitest";
import { CALLED_FIXTURES, EFFECT_ORDER_FIXTURES } from "./test-support/declaration-order-called-fixtures.js";
import { FORCED_FIXTURES, type OrderFixture } from "./test-support/declaration-order-fixtures.js";
import { REPORTED_FIXTURES } from "./test-support/declaration-order-reported-fixtures.js";
import { declarationOrderReports, loadStatements, movedBelow } from "./test-support/declaration-order.js";

const PINNED_FIXTURES = [...FORCED_FIXTURES, ...CALLED_FIXTURES];

describe("declarations the rule leaves above their dependent", { timeout: 30_000 }, () => {
  it.each(PINNED_FIXTURES)("$name: loads as written and is not reported", (fixture) => {
    const reports = declarationOrderReports(fixture.statements.join("\n"), fixture.options);

    expect(reports.map((report) => report.name)).not.toContain(nameAt(fixture));
    expect(loadStatements(fixture.statements)).toEqual([`result ${fixture.result}`]);
  });

  it.each(PINNED_FIXTURES)("$name: throws when moved below", (fixture) => {
    const moved = movedBelow(fixture.statements, fixture.declaration, fixture.below);

    expect(() => loadStatements(moved)).toThrow(/ReferenceError: Cannot access '\w+' before initialization/u);
  });
});

describe("declarations the rule leaves above a statement run for its effect", { timeout: 30_000 }, () => {
  it.each(EFFECT_ORDER_FIXTURES)("$name: is not reported, and computes another result when moved below", (fixture) => {
    const moved = movedBelow(fixture.statements, fixture.declaration, fixture.below);

    expect(declarationOrderReports(fixture.statements.join("\n"))).toEqual([]);
    expect(loadStatements(fixture.statements)).toEqual([`result ${fixture.result}`]);
    expect(loadStatements(moved)).toEqual([`result ${fixture.movedResult}`]);
  });
});

describe("declarations the rule reports", { timeout: 30_000 }, () => {
  it.each(REPORTED_FIXTURES)("$name: is reported with its first user", (fixture) => {
    const reports = declarationOrderReports(fixture.statements.join("\n"), fixture.options);

    expect(reports).toEqual([{ name: fixture.reported, user: fixture.user }]);
    expect(nameAt(fixture)).toBe(fixture.reported);
  });

  it.each(REPORTED_FIXTURES)("$name: loads with the same trace once moved below its first user", (fixture) => {
    const moved = movedBelow(fixture.statements, fixture.declaration, fixture.below);

    expect(loadStatements(fixture.statements)).toEqual([`result ${fixture.result}`]);
    expect(loadStatements(moved)).toEqual([`result ${fixture.result}`]);
    expect(declarationOrderReports(moved.join("\n"), fixture.options)).toEqual([]);
  });
});

function nameAt(fixture: OrderFixture): string {
  const match = DECLARED_NAME.exec(fixture.statements[fixture.declaration]);
  return match === null ? "" : match[1];
}

const DECLARED_NAME = /^(?:export )?(?:const|class|function) (\w+)/u;
