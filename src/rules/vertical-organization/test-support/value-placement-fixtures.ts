/**
 * @file Lists runnable module layouts with one value below a function or a
 * class: values module evaluation order holds there, values a statement run
 * for its effect holds there, and values that can move to the top.
 */

/** A module as ordered statements, and the move of one value above another statement. */
export interface PlacementFixture {
  readonly name: string;
  /** Top-level statements; the last exports `consumerResult`. */
  readonly statements: readonly string[];
  /** Index of the value the fixture is about. */
  readonly value: number;
  /** Index of the function or class the value would move above. */
  readonly above: number;
  readonly result: string;
  readonly options?: Readonly<Record<string, unknown>>;
}

/**
 * Layouts the rule leaves alone: the module loads as written and throws once
 * the value moves above the function, because it then sits above a `const`
 * function or a class it evaluates while the module loads.
 */
export const HELD_FIXTURES: readonly PlacementFixture[] = [
  {
    name: "a layer built from a tag class and a const loader",
    statements: [
      "const load = Effect.fn('load')(function* () { return yield* readDirectory(); });",
      "class Settings extends Context.Tag('Settings')() {}",
      "export const settingsLayer = Layer.effect(Settings, load());",
      "function readDirectory() { return Effect.succeed('/etc/settings'); }",
      "export const consumerResult = `${settingsLayer.key} ${settingsLayer.build()}`;",
    ],
    value: 2,
    above: 0,
    result: "Settings /etc/settings",
  },
  {
    name: "a layer built from a tag class alone",
    statements: [
      "function describe() { return `${settingsLayer.key} ${settingsLayer.build()}`; }",
      "class Settings extends Context.Tag('Settings')() {}",
      "const settingsLayer = Layer.succeed(Settings, '/etc/settings');",
      "export const consumerResult = describe();",
    ],
    value: 2,
    above: 0,
    result: "Settings /etc/settings",
  },
  {
    name: "a value built by a const function",
    statements: [
      "const format = (value) => value.trim();",
      "const DEFAULT_LABEL = format(' none ');",
      "function label(value) { return value ?? DEFAULT_LABEL; }",
      "export const consumerResult = label();",
    ],
    value: 1,
    above: 0,
    result: "none",
  },
  {
    name: "an instance of a class",
    statements: [
      "function cached(key) { return cache.get(key); }",
      "class Cache { get(key) { return key.toUpperCase(); } }",
      "const cache = new Cache();",
      "export const consumerResult = cached('a');",
    ],
    value: 2,
    above: 0,
    result: "A",
  },
  {
    name: "an instance of a const bound to a class expression",
    statements: [
      "function cached(key) { return cache.get(key); }",
      "const Cache = class { get(key) { return key.toUpperCase(); } };",
      "const cache = new Cache();",
      "export const consumerResult = cached('a');",
    ],
    value: 2,
    above: 0,
    result: "A",
  },
  {
    name: "a value that reaches a const function through a hoisted function",
    statements: [
      "const rows = () => ['a', 'b'];",
      "const table = build();",
      "function build() { return new Set(rows()); }",
      "export const consumerResult = String(table.size);",
    ],
    value: 1,
    above: 0,
    result: "2",
  },
  {
    name: "a value built from a value that a class holds below",
    statements: [
      "function known(key) { return keys.includes(key); }",
      "class Registry { rows = 1; }",
      "const registry = new Registry();",
      "const keys = Object.keys(registry);",
      "export const consumerResult = String(known('rows'));",
    ],
    value: 3,
    above: 0,
    result: "true",
  },
  {
    name: "a table of const functions",
    statements: [
      "function dispatch(kind) { return HANDLERS[kind](); }",
      "const open = () => 'opened';",
      "const HANDLERS = { open };",
      "export const consumerResult = dispatch('open');",
    ],
    value: 2,
    above: 0,
    result: "opened",
  },
  {
    name: "a value an effect run at load computes through a const function",
    statements: [
      "function start() { return Effect.runSync(Effect.gen(function* () { return read(); })); }",
      "const read = () => 'value';",
      "const started = start();",
      "export const consumerResult = started;",
    ],
    value: 2,
    above: 0,
    result: "value",
  },
];

/**
 * Layouts the rule leaves alone because a statement that declares nothing runs
 * between the function and the value: the module loads either way, but with
 * another result once the value moves above that statement.
 */
export const EFFECT_FIXTURES: readonly EffectFixture[] = [
  {
    name: "a value read from a registry after a statement fills it",
    statements: [
      "const registry = new Map();",
      "function sizeAtStart() { return size; }",
      "registry.set('first', 1);",
      "const size = registry.size;",
      "export const consumerResult = String(sizeAtStart());",
    ],
    value: 3,
    above: 1,
    result: "1",
    movedResult: "0",
  },
  {
    name: "a value copied from a counter after a statement advances it",
    statements: [
      "let counter = 0;",
      "function firstCount() { return first; }",
      "counter += 1;",
      "const first = counter;",
      "export const consumerResult = String(firstCount());",
    ],
    value: 3,
    above: 1,
    result: "1",
    movedResult: "0",
  },
];

/** A fixture whose move changes what the module computes instead of making it throw. */
export interface EffectFixture extends PlacementFixture {
  /** The result once the value sits above the statement that runs for its effect. */
  readonly movedResult: string;
}

/**
 * Layouts the rule reports: the module computes the same result once the
 * value moves above the function or the class the report names.
 */
export const REPORTED_FIXTURES: readonly ReportedFixture[] = [
  {
    name: "a constant below the function that reads it",
    statements: [
      "function limit() { return LIMIT; }",
      "const LIMIT = 3;",
      "export const consumerResult = String(limit());",
    ],
    value: 1,
    above: 0,
    result: "3",
    reported: "LIMIT",
    named: "limit",
  },
  {
    name: "a constant below the wrapped generator that reads it",
    statements: [
      "const limit = Effect.fn('limit')(function* () { return LIMIT; });",
      "const LIMIT = 3;",
      "export const consumerResult = String(Effect.runSync(limit()));",
    ],
    value: 1,
    above: 0,
    result: "3",
    reported: "LIMIT",
    named: "limit",
  },
  {
    name: "a value built by a hoisted function",
    statements: [
      "function lookup(key) { return table.has(key); }",
      "function build() { return new Set(['a']); }",
      "const table = build();",
      "export const consumerResult = String(lookup('a'));",
    ],
    value: 2,
    above: 0,
    result: "true",
    reported: "table",
    named: "lookup",
  },
  {
    name: "a table of hoisted functions",
    statements: [
      "function dispatch(kind) { return HANDLERS[kind](); }",
      "function open() { return 'opened'; }",
      "const HANDLERS = { open };",
      "export const consumerResult = dispatch('open');",
    ],
    value: 2,
    above: 0,
    result: "opened",
    reported: "HANDLERS",
    named: "dispatch",
  },
  {
    name: "a schema below the function that decodes with it",
    statements: [
      "function read(input) { return Schema.decodeUnknown(Settings)(input); }",
      "const Settings = Schema.Struct({ port: Schema.String });",
      "export const consumerResult = String(read({ port: '80' }));",
    ],
    value: 1,
    above: 0,
    result: "true",
    reported: "Settings",
    named: "read",
  },
  {
    name: "a value a wrapped generator computes only when its result is run",
    statements: [
      "function start() { return Effect.fn(function* () { return read(); }); }",
      "const read = () => 'value';",
      "const started = start();",
      "export const consumerResult = String(Effect.runSync(started()));",
    ],
    value: 2,
    above: 0,
    result: "value",
    reported: "started",
    named: "start",
  },
  {
    name: "a constant below the class that reads it",
    statements: [
      "class Limits { current() { return LIMIT; } }",
      "const LIMIT = 3;",
      "export const consumerResult = String(new Limits().current());",
    ],
    value: 1,
    above: 0,
    result: "3",
    reported: "LIMIT",
    named: "Limits",
  },
  {
    name: "a constant below a configured function wrapper",
    statements: [
      "const capped = traced(() => LIMIT);",
      "const LIMIT = 3;",
      "export const consumerResult = String(capped());",
    ],
    value: 1,
    above: 0,
    result: "3",
    reported: "LIMIT",
    named: "capped",
    options: { functionWrappers: ["traced"] },
  },
  {
    name: "a value built from literals below a statement that runs for its effect",
    statements: [
      "function names() { return NAMES.join(); }",
      "globalThis.started = true;",
      "const NAMES = ['a', 'b'];",
      "export const consumerResult = names();",
    ],
    value: 2,
    above: 0,
    result: "a,b",
    reported: "NAMES",
    named: "names",
  },
];

interface ReportedFixture extends PlacementFixture {
  readonly reported: string;
  /** The function or class the report names. */
  readonly named: string;
}
