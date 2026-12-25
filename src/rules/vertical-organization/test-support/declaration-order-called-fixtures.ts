/**
 * @file Lists runnable module layouts where a declaration is evaluated at load
 * through code another declaration holds: a class member, a function kept in a
 * value, or an effect run through a helper.
 */

import type { OrderFixture } from "./declaration-order-fixtures.js";

const RESULT = "export const consumerResult = String(value);";
const READ = "function read() { return LIMIT; }";
const LAZY_LOAD = "const load = Effect.fn(function* () { return read(); });";

/**
 * Layouts the graph holds: a statement above the hoisted `read` reaches
 * it at load, so the module throws once the constant moves below `read`.
 */
export const CALLED_FIXTURES: readonly OrderFixture[] = [
  {
    name: "a constant read through a static method called at module level",
    statements: ["const LIMIT = 3;", "class Limits { static make() { return read(); } }", "const value = Limits.make();", READ, RESULT],
    declaration: 0,
    below: 3,
    result: "3",
  },
  {
    name: "a constant read through a method of an instance made at module level",
    statements: ["const LIMIT = 3;", "class Limits { get() { return read(); } }", "const value = new Limits().get();", READ, RESULT],
    declaration: 0,
    below: 3,
    result: "3",
  },
  {
    name: "a constant read through a static getter read at module level",
    statements: ["const LIMIT = 3;", "class Limits { static get current() { return read(); } }", "const value = Limits.current;", READ, RESULT],
    declaration: 0,
    below: 3,
    result: "3",
  },
  {
    name: "a constant read through an instance field of an instance made at module level",
    statements: ["const LIMIT = 3;", "class Limits { current = read(); }", "const value = new Limits().current;", READ, RESULT],
    declaration: 0,
    below: 3,
    result: "3",
  },
  {
    name: "a constant read through the constructor of a base class",
    statements: [
      "const LIMIT = 3;",
      "class Base { constructor() { this.current = read(); } }",
      "class Limits extends Base {}",
      "const value = new Limits().current;",
      READ,
      RESULT,
    ],
    declaration: 0,
    below: 4,
    result: "3",
  },
  {
    name: "a constant read through a method of a class expression",
    statements: ["const LIMIT = 3;", "const Limits = class { get() { return read(); } };", "const value = new Limits().get();", READ, RESULT],
    declaration: 0,
    below: 3,
    result: "3",
  },
  {
    name: "a constant read through a method the class calls in its own static initializer",
    statements: [
      "const LIMIT = 3;",
      "class Limits { static make() { return read(); } static current = this.make(); }",
      "const value = Limits.current;",
      READ,
      RESULT,
    ],
    declaration: 0,
    below: 3,
    result: "3",
  },
  {
    name: "a constant read through a method the class calls in its own static block",
    statements: [
      "const LIMIT = 3;",
      "class Limits { static current; static { Limits.current = new Limits().get(); } get() { return read(); } }",
      "const value = Limits.current;",
      READ,
      RESULT,
    ],
    declaration: 0,
    below: 3,
    result: "3",
  },
  {
    name: "a constant read through a plain function a wrapper keeps inside a value",
    statements: ["const LIMIT = 3;", "const handlers = { limit: Effect.fn(() => read()) };", "const value = handlers.limit();", READ, RESULT],
    declaration: 0,
    below: 3,
    result: "3",
  },
  {
    name: "a constant read by a lazy body that a local function runs",
    statements: [
      "const LIMIT = 3;",
      LAZY_LOAD,
      "const value = execute(load());",
      READ,
      "function execute(effect) { return Effect.runSync(effect); }",
      RESULT,
    ],
    declaration: 0,
    below: 3,
    result: "3",
  },
  {
    name: "a constant read by a lazy body that an alias of the runner runs",
    statements: ["const LIMIT = 3;", "const execute = Effect.runSync;", LAZY_LOAD, "const value = execute(load());", READ, RESULT],
    declaration: 0,
    below: 4,
    result: "3",
  },
  {
    name: "a constant read by a lazy callback that a runner behind a value runs",
    statements: [
      "const LIMIT = 3;",
      "const runtime = { start: (effect) => execute(effect) };",
      "const program = Effect.gen(function* () { return read(); });",
      "const value = runtime.start(program);",
      READ,
      "function execute(effect) { return Effect.runSync(effect); }",
      RESULT,
    ],
    declaration: 0,
    below: 4,
    result: "3",
  },
];
