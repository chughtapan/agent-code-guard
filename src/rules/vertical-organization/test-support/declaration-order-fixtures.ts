/**
 * @file Lists runnable module layouts where evaluation order forces a
 * declaration above its dependent, so prefer-declaration-below-first-use
 * leaves it alone.
 */

/** The constant the layer fixtures read through a lazy body. */
export const DIRECTORY_STATEMENT = "const DIRECTORY = '/etc/settings';";

/** A layer built at load from a tag and a loader whose body reads the directory lazily. */
export const LAYER_STATEMENTS = [
  "const load = Effect.fn('load')(function* () { return yield* readDirectory(); });",
  "class Settings extends Context.Tag('Settings')() {}",
  "export const settingsLayer = Layer.effect(Settings, load());",
  "function readDirectory() { return Effect.succeed(DIRECTORY); }",
];

/** The result statement shared by the layer fixtures. */
export const LAYER_RESULT_STATEMENT = "export const consumerResult = `${settingsLayer.key} ${settingsLayer.build()}`;";

/**
 * Layouts the rule leaves alone: the module loads as written and throws once
 * the declaration moves below the statement that evaluates it.
 */
export const FORCED_FIXTURES: readonly OrderFixture[] = [
  {
    name: "a schema composed from an earlier schema",
    statements: [
      "const Address = Schema.Struct({ city: Schema.String });",
      "export const Person = Schema.Struct({ address: Address });",
      "export const consumerResult = Object.keys(Person.fields.address.fields).join();",
    ],
    declaration: 0,
    below: 1,
    result: "city",
  },
  {
    name: "a decoder built from a schema at module level",
    statements: [
      "export function read(input) { return decode(input); }",
      "const settings = Schema.Struct({ port: Schema.String });",
      "const decode = Schema.decodeUnknown(settings);",
      "export const consumerResult = String(read({ port: '80' }));",
    ],
    declaration: 1,
    below: 2,
    result: "true",
  },
  {
    name: "the loader a layer calls at module level",
    statements: [...LAYER_STATEMENTS, DIRECTORY_STATEMENT, LAYER_RESULT_STATEMENT],
    declaration: 0,
    below: 2,
    result: "Settings /etc/settings",
  },
  {
    name: "the tag a layer names at module level",
    statements: [...LAYER_STATEMENTS, DIRECTORY_STATEMENT, LAYER_RESULT_STATEMENT],
    declaration: 1,
    below: 2,
    result: "Settings /etc/settings",
  },
  {
    name: "a constant a class heritage expression reads",
    statements: [
      "const TAG = 'SettingsError';",
      "export class SettingsError extends Data.TaggedError(TAG) {}",
      "export const consumerResult = new SettingsError()._tag;",
    ],
    declaration: 0,
    below: 1,
    result: "SettingsError",
  },
  {
    name: "a constant a static initializer reads",
    statements: [
      "export function limit() { return Registry.limit; }",
      "const LIMIT = 3;",
      "class Registry { static limit = LIMIT; }",
      "export const consumerResult = String(limit());",
    ],
    declaration: 1,
    below: 2,
    result: "3",
  },
  {
    name: "a constant a static block reads",
    statements: [
      "export function names() { return Registry.names; }",
      "const NAMES = ['a', 'b'];",
      "class Registry { static names; static { Registry.names = NAMES; } }",
      "export const consumerResult = names().join();",
    ],
    declaration: 1,
    below: 2,
    result: "a,b",
  },
  {
    name: "a constant read by the hoisted function that builds a value",
    statements: [
      "export function lookup(key) { return table.has(key); }",
      "const ROWS = ['a', 'b'];",
      "const table = build();",
      "function build() { return new Set(ROWS); }",
      "export const consumerResult = String(lookup('a'));",
    ],
    declaration: 1,
    below: 2,
    result: "true",
  },
  {
    name: "a constant an immediately invoked function reads",
    statements: [
      "export function seed() { return state.seed; }",
      "const SEED = 7;",
      "const state = (() => ({ seed: SEED }))();",
      "export const consumerResult = String(seed());",
    ],
    declaration: 1,
    below: 2,
    result: "7",
  },
  {
    name: "a constant a module-level map callback reads",
    statements: [
      "export function known(id) { return ids.includes(id); }",
      "const PREFIX = 'rule/';",
      "const ids = ['a', 'b'].map((id) => PREFIX + id);",
      "export const consumerResult = String(known('rule/a'));",
    ],
    declaration: 1,
    below: 2,
    result: "true",
  },
  {
    name: "a constant among the wrapper arguments of a function",
    statements: [
      "const POLICY = { times: 3 };",
      "const fetchUser = Effect.fn('fetchUser')(function* () { return 1; }, Effect.retry(POLICY));",
      "export const consumerResult = String(Effect.runSync(fetchUser()));",
    ],
    declaration: 0,
    below: 1,
    result: "1",
  },
  {
    name: "a constant read by an effect that runs at module level",
    statements: [
      "export function port() { return started; }",
      "const PORT = 8080;",
      "const started = Effect.runSync(Effect.gen(function* () { return PORT; }));",
      "export const consumerResult = String(port());",
    ],
    declaration: 1,
    below: 2,
    result: "8080",
  },
  {
    name: "a constant read by a lazy body that an effect runs at module level",
    statements: [
      "const DIRECTORY = '/etc/settings';",
      "const load = Effect.fn(function* () { return yield* readDirectory(); });",
      "export const settings = Effect.runSync(load());",
      "function readDirectory() { return Effect.succeed(DIRECTORY); }",
      "export const consumerResult = settings;",
    ],
    declaration: 0,
    below: 3,
    result: "/etc/settings",
  },
  {
    name: "a constant read by a plain function a wrapper runs when called",
    statements: [
      "const DIRECTORY = '/etc/settings';",
      "const load = Effect.fn(() => readDirectory());",
      "export const settingsLayer = Layer.effect({ key: 'Settings' }, load());",
      "function readDirectory() { return Effect.succeed(DIRECTORY); }",
      "export const consumerResult = settingsLayer.build();",
    ],
    declaration: 0,
    below: 3,
    result: "/etc/settings",
  },
];

/** A module as ordered statements, and the one move the fixture makes. */
export interface OrderFixture {
  readonly name: string;
  readonly statements: readonly string[];
  /** Index of the declaration the fixture is about. */
  readonly declaration: number;
  /** Index of the statement the declaration is moved below. */
  readonly below: number;
  readonly result: string;
  readonly options?: Readonly<Record<string, unknown>>;
}
