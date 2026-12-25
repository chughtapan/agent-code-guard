/**
 * @file Lists runnable module layouts where prefer-declaration-below-first-use
 * reports a declaration that can move below its first user.
 */

import {
  DIRECTORY_STATEMENT,
  LAYER_RESULT_STATEMENT,
  LAYER_STATEMENTS,
  type OrderFixture,
} from "./declaration-order-fixtures.js";

/**
 * Layouts the rule reports: the module still loads once the declaration moves
 * below its first user.
 */
export const REPORTED_FIXTURES: readonly ReportedFixture[] = [
  {
    name: "a constant above the only function that reads it",
    statements: [
      "const LIMIT = 3;",
      "function limit() { return LIMIT; }",
      "export const consumerResult = String(limit());",
    ],
    declaration: 0,
    below: 1,
    result: "3",
    reported: "LIMIT",
    user: "limit",
  },
  {
    name: "a constant read inside an Effect.fn generator",
    statements: [
      "const LIMIT = 3;",
      "const limit = Effect.fn('limit')(function* () { return LIMIT; });",
      "export const consumerResult = String(Effect.runSync(limit()));",
    ],
    declaration: 0,
    below: 1,
    result: "3",
    reported: "LIMIT",
    user: "limit",
  },
  {
    name: "a constant read inside an Effect.gen",
    statements: [
      "const LIMIT = 3;",
      "const program = Effect.gen(function* () { return LIMIT; });",
      "export const consumerResult = String(Effect.runSync(program));",
    ],
    declaration: 0,
    below: 1,
    result: "3",
    reported: "LIMIT",
    user: "program",
  },
  {
    name: "a constant read inside an arrow function",
    statements: [
      "const LIMIT = 3;",
      "const limit = () => LIMIT;",
      "export const consumerResult = String(limit());",
    ],
    declaration: 0,
    below: 1,
    result: "3",
    reported: "LIMIT",
    user: "limit",
  },
  {
    name: "a constant read inside a class method, constructor and instance field",
    statements: [
      "const START = 4;",
      "class Counter { count = START; constructor(step = START) { this.step = step; } next() { return this.count + this.step + START; } }",
      "export const consumerResult = String(new Counter().next());",
    ],
    declaration: 0,
    below: 1,
    result: "12",
    reported: "START",
    user: "Counter",
  },
  {
    name: "an internal class above its first user",
    statements: [
      "class Cache { rows = new Map([['a', 'b']]); }",
      "function makeCache() { return new Cache(); }",
      "export const consumerResult = makeCache().rows.get('a');",
    ],
    declaration: 0,
    below: 1,
    result: "b",
    reported: "Cache",
    user: "makeCache",
  },
  {
    name: "a constant whose load dependent sits below the first user",
    statements: [
      "const BASE = 10;",
      "function base() { return BASE; }",
      "const doubled = BASE * 2;",
      "export const consumerResult = String(base() + doubled);",
    ],
    declaration: 0,
    below: 1,
    result: "30",
    reported: "BASE",
    user: "base",
  },
  {
    name: "the last schema of a chain",
    statements: [
      "const Address = Schema.Struct({ city: Schema.String });",
      "const Person = Schema.Struct({ address: Address });",
      "function fields() { return Object.keys(Person.fields); }",
      "export const consumerResult = fields().join();",
    ],
    declaration: 1,
    below: 2,
    result: "address",
    reported: "Person",
    user: "fields",
  },
  {
    name: "a constant read by what a lazy generator body calls",
    statements: [DIRECTORY_STATEMENT, ...LAYER_STATEMENTS, LAYER_RESULT_STATEMENT],
    declaration: 0,
    below: 4,
    result: "Settings /etc/settings",
    reported: "DIRECTORY",
    user: "readDirectory",
  },
  {
    name: "a constant read by a configured function wrapper",
    statements: [
      "const LIMIT = 3;",
      "const capped = traced(() => LIMIT);",
      "export const consumerResult = String(capped());",
    ],
    declaration: 0,
    below: 1,
    result: "3",
    reported: "LIMIT",
    user: "capped",
    options: { functionWrappers: ["traced"] },
  },
  {
    name: "a constant read by a configured deferred callback",
    statements: [
      "const LIMIT = 3;",
      "const program = Effect.suspend(() => Effect.succeed(LIMIT));",
      "export const consumerResult = String(Effect.runSync(program));",
    ],
    declaration: 0,
    below: 1,
    result: "3",
    reported: "LIMIT",
    user: "program",
    options: { deferredCallbacks: ["Effect.suspend"] },
  },
];

interface ReportedFixture extends OrderFixture {
  readonly reported: string;
  readonly user: string;
}
