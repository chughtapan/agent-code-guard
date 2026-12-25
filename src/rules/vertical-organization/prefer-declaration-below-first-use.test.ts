/**
 * @file Covers the declarations prefer-declaration-below-first-use leaves
 * above their user because module evaluation order needs them there.
 */

import { preferDeclarationBelowFirstUse as rule } from "./prefer-declaration-below-first-use.js";
import { stepdownRuleTester } from "./test-support/stepdown.js";

const ruleTester = stepdownRuleTester();

ruleTester.run("prefer-declaration-below-first-use: forced load order", rule, {
  valid: [
    {
      name: "a schema composed from an earlier schema, both above their first function",
      code: `
        const Address = Schema.Struct({ city: Schema.String });
        export const Person = Schema.Struct({ name: Schema.String, address: Address });
        export function isPerson(input: unknown) { return Schema.is(Person)(input); }
      `,
    },
    {
      name: "a schema chain below its first function stays in dependency order",
      code: `
        export function isPerson(input: unknown) { return Schema.is(Person)(input); }
        const Address = Schema.Struct({ city: Schema.String });
        const Person = Schema.Struct({ name: Schema.String, address: Address });
      `,
    },
    {
      name: "a decoder built at module level keeps its schema above it",
      code: `
        export function read(input: unknown) { return decode(input); }
        const settings = Schema.Struct({ port: Schema.Number });
        const decode = Schema.decodeUnknown(settings);
      `,
    },
    {
      name: "a layer keeps its tag and loader above it and the loader's internals below it",
      code: `
        const load = Effect.fn("load")(function* () { return yield* readDirectory(); });
        class Settings extends Context.Tag("Settings")<Settings, string>() {}
        export const settingsLayer = Layer.effect(Settings, load());
        function readDirectory() { return Effect.succeed(DIRECTORY); }
        const DIRECTORY = "/etc/settings";
      `,
    },
    {
      name: "a class heritage expression reads a constant above it",
      code: `
        const TAG = "SettingsError";
        export class SettingsError extends Data.TaggedError(TAG)<{ readonly reason: string }> {}
        export function fail(reason: string) { return new SettingsError({ reason }); }
      `,
    },
    {
      name: "a static initializer and a static block read constants above the class",
      code: `
        export function registry() { return Registry; }
        const LIMIT = 3;
        const NAMES = ["a", "b"];
        class Registry {
          static readonly limit = LIMIT;
          static names: readonly string[];
          static { Registry.names = NAMES; }
        }
      `,
    },
    {
      name: "a decorator and a computed key read constants above the class",
      code: `
        export function users() { return new Users(); }
        const ROUTE = "/users";
        const KEY = "list";
        const PARAMETER = "id";
        class Users {
          @route(ROUTE) [KEY](@named(PARAMETER) id: string) { return id; }
        }
      `,
    },
    {
      name: "an enum initializer reads a constant above it",
      code: `
        export function high() { return Level.High; }
        const BASE = 10;
        enum Level { Low = BASE, High = BASE * 2 }
      `,
    },
    {
      name: "a value built by a hoisted function keeps what that function reads above the value",
      code: `
        export function lookup(key: string) { return table.has(key); }
        const ROWS = ["a", "b"];
        const table = build();
        function build() { return new Set(ROWS); }
      `,
    },
    {
      name: "a hoisted function reached through another function is followed",
      code: `
        export function describe() { return header; }
        const SEPARATOR = ",";
        const header = render();
        function render() { return join(["a", "b"]); }
        function join(parts: readonly string[]) { return parts.join(SEPARATOR); }
      `,
    },
    {
      name: "an immediately invoked function reads a constant at load",
      code: `
        export function seed() { return state.seed; }
        const SEED = 7;
        const state = (() => ({ seed: SEED }))();
      `,
    },
    {
      name: "a callback passed to an unknown call is treated as evaluated at load",
      code: `
        export function known(id: string) { return ids.includes(id); }
        const PREFIX = "rule/";
        const ids = ["a", "b"].map((id) => PREFIX + id);
      `,
    },
    {
      name: "an object-literal method is treated as evaluated at load",
      code: `
        export function limit() { return handlers.limit(); }
        const LIMIT = 3;
        const handlers = { limit() { return LIMIT; } };
      `,
    },
    {
      name: "the wrapper arguments of a function are evaluated at load",
      code: `
        const POLICY = { times: 3 };
        const fetchUser = Effect.fn("fetchUser")(function* () { return 1; }, Effect.retry(POLICY));
        export function run() { return fetchUser(); }
      `,
    },
    {
      name: "a statement that runs an effect may evaluate its deferred callback at load",
      code: `
        export function port() { return started; }
        const PORT = 8080;
        const started = Effect.runSync(Effect.gen(function* () { return PORT; }));
      `,
    },
    {
      name: "a statement that runs an effect needs what a lazy body reads",
      code: `
        const DIRECTORY = "/etc/settings";
        const load = Effect.fn(function* () { return yield* readDirectory(); });
        export const settings = Effect.runSync(load());
        function readDirectory() { return Effect.succeed(DIRECTORY); }
      `,
    },
    {
      name: "lazyBodies false follows a wrapped generator body into what it reads",
      code: `
        const DIRECTORY = "/etc/settings";
        const load = Effect.fn(function* () { return yield* readDirectory(); });
        export const settingsLayer = Layer.effect(Settings, load());
        function readDirectory() { return Effect.succeed(DIRECTORY); }
      `,
      options: [{ lazyBodies: false }],
    },
    {
      name: "a load reference outweighs a deferred reference from the same declaration",
      code: `
        const LIMIT = 3;
        export const first = combine(LIMIT, Effect.gen(function* () { return LIMIT; }));
        const OTHER = 4;
        export const second = combine(Effect.gen(function* () { return OTHER; }), OTHER);
      `,
    },
    {
      name: "a computed key of an instance field is evaluated when the class is defined",
      code: `
        const KEY = "count";
        export class Counter { [KEY] = 0; }
      `,
    },
    {
      name: "a const arrow called at load is followed into the hoisted function it calls",
      code: `
        const ROWS = ["a", "b"];
        const build = () => collect();
        export const table = build();
        function collect() { return new Set(ROWS); }
      `,
    },
    {
      name: "mutually recursive functions called at load are followed once",
      code: `
        const DEPTH = 3;
        export const levels = descend(0);
        function descend(level: number): number { return level < DEPTH ? ascend(level) : level; }
        function ascend(level: number): number { return descend(level + 1); }
      `,
    },
    {
      name: "a bare run call may evaluate its deferred callback at load",
      code: `
        export function port() { return started; }
        const PORT = 8080;
        const started = run(Effect.gen(function* () { return PORT; }));
      `,
    },
    {
      name: "an effect that runs at load needs what the deferred values it reaches read",
      code: `
        const DIRECTORY = "/etc/settings";
        const outer = Effect.gen(function* () { return yield* inner; });
        const inner = Effect.gen(function* () { return read(); });
        export const started = Effect.runSync(outer);
        function read() { return DIRECTORY; }
      `,
    },
    {
      name: "a lazy body reached first by a call and then by a function that runs it",
      code: `
        const DIRECTORY = "/etc/settings";
        const load = Effect.fn(function* () { return read(); });
        export const started = pair(start(), load());
        function read() { return DIRECTORY; }
        function start() { return Effect.runSync(load()); }
      `,
    },
    {
      name: "a lazy body reached first by a function that runs it and then by a call",
      code: `
        const DIRECTORY = "/etc/settings";
        const load = Effect.fn(function* () { return read(); });
        export const started = pair(load(), start());
        function read() { return DIRECTORY; }
        function start() { return Effect.runSync(load()); }
      `,
    },
    {
      name: "a wrapper that is not configured leaves its callback evaluated at load",
      code: `
        const LIMIT = 3;
        export const capped = traced(() => LIMIT);
        export const program = Effect.suspend(() => Effect.succeed(LIMIT));
      `,
    },
  ],
  invalid: [],
});
