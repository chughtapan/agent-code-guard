/**
 * @file Covers the layouts prefer-values-above-functions accepts: values at
 * the top, values module evaluation order holds below a const function or a
 * class, and declarations that are not values.
 */

import { preferValuesAboveFunctions as rule } from "./prefer-values-above-functions.js";
import { stepdownRuleTester } from "./test-support/stepdown.js";

const ruleTester = stepdownRuleTester();

ruleTester.run("prefer-values-above-functions: values at the top", rule, {
  valid: [
    {
      name: "imports, constants, schemas, a decoder and an enum above the functions",
      code: `
        import { Schema } from "effect";
        const DEFAULT_PORT = 80;
        export const Settings = Schema.Struct({ port: Schema.Number });
        const decode = Schema.decodeUnknown(Settings);
        enum Level { Low, High }
        export function read(input: unknown) { return decode(input); }
        function level() { return DEFAULT_PORT > 0 ? Level.High : Level.Low; }
      `,
    },
    {
      name: "a file with values and no function",
      code: `
        export const LIMIT = 3;
        export const DOUBLE = LIMIT * 2;
      `,
    },
    {
      name: "a file with functions and no value",
      code: `
        export function run() { return helper(); }
        const helper = () => 1;
      `,
    },
    {
      name: "types and classes among the values",
      code: `
        interface Settings { readonly port: number }
        export class SettingsError extends Error {}
        const DEFAULTS: Settings = { port: 80 };
        type Port = Settings["port"];
        const LIMIT = 3;
        export function port(): Port { return DEFAULTS.port + LIMIT; }
      `,
    },
    {
      name: "a class above a value it only names in a type",
      code: `
        export class Limits { current: typeof LIMIT = 3; }
        const LIMIT = 3;
      `,
    },
    {
      name: "a class and a namespace below the values they read",
      code: `
        const LIMIT = 3;
        export class Limits { current() { return LIMIT; } }
        namespace Defaults { export const limit = LIMIT; }
        export function limit() { return Defaults.limit; }
      `,
    },
    {
      name: "a declaration of the same name in another scope is not a read",
      code: `
        export class Limits { current(LIMIT: number) { return LIMIT; } }
        const LIMIT = 3;
      `,
    },
  ],
  invalid: [],
});

ruleTester.run("prefer-values-above-functions: values held below", rule, {
  valid: [
    {
      name: "a layer below the tag class and the const loader it calls at load",
      code: `
        const loadSettings = Effect.fn("loadSettings")(function* () { return yield* readDirectory(); });
        class Settings extends Context.Tag("Settings")<Settings, string>() {}
        export const settingsLayer = Layer.effect(Settings, loadSettings());
        function readDirectory() { return Effect.succeed("/etc/settings"); }
      `,
    },
    {
      name: "a value built by a const function",
      code: `
        const format = (value: string) => value.trim();
        const DEFAULT_LABEL = format(" none ");
        export function label(value?: string) { return value ?? DEFAULT_LABEL; }
      `,
    },
    {
      name: "a value built from a class sits anywhere after it",
      code: `
        export function cached(key: string) { return cache.get(key); }
        class Cache { get(key: string) { return key; } }
        function other() { return 1; }
        const cache = new Cache();
      `,
    },
    {
      name: "a value built from a const bound to a class expression",
      code: `
        export function cached(key: string) { return cache.get(key); }
        const Cache = class { get(key: string) { return key; } };
        const cache = new Cache();
      `,
    },
    {
      name: "a value built from a namespace member",
      code: `
        export function port() { return current; }
        namespace Defaults { export const port = 80; }
        const current = Defaults.port;
      `,
    },
    {
      name: "a value that reaches a const function through a hoisted function",
      code: `
        const rows = () => ["a", "b"];
        const table = build();
        function build() { return new Set(rows()); }
      `,
    },
    {
      name: "a value built from a value that is held below",
      code: `
        export function known(key: string) { return keys.includes(key); }
        class Registry { static rows = ["a"]; }
        const registry = new Registry();
        const keys = Object.keys(registry);
      `,
    },
    {
      name: "a table of const functions sits below them",
      code: `
        export function dispatch(kind: Kind) { return HANDLERS[kind](); }
        const open = () => "open";
        const close = () => "close";
        const HANDLERS = { open, close };
      `,
    },
    {
      name: "an object whose arrow names a const function is treated as evaluating it at load",
      code: `
        export function dispatch(kind: Kind) { return HANDLERS[kind](); }
        const open = () => "open";
        const HANDLERS = { open: () => open() } as const;
      `,
    },
    {
      name: "a value the class it needs reads back",
      code: `
        export class Registry { static make() { return new Registry(); } current() { return registry; } }
        const registry = Registry.make();
      `,
    },
    {
      name: "what a value held below its reader is built from",
      code: `
        export class Registry { static make(size: number) { return new Registry(); } current() { return registry; } }
        const SIZE = 3;
        const registry = Registry.make(SIZE);
      `,
    },
    {
      name: "a statement that runs an effect needs what a lazy body calls",
      code: `
        function start() { return Effect.runSync(Effect.gen(function* () { return read(); })); }
        const read = () => "value";
        export const started = start();
      `,
    },
    {
      name: "lazyBodies false follows a wrapped generator body at load",
      code: `
        function start() { return Effect.fn(function* () { return read(); }); }
        const read = () => "value";
        export const started = start();
      `,
      options: [{ lazyBodies: false }],
    },
    {
      name: "deferredCallbacks replaces the calls that keep a callback for later",
      code: `
        const loadSettings = Effect.fn("loadSettings")(function* () { return "settings"; });
        export const pending = Effect.suspend(() => loadSettings()).pipe(Effect.either, Effect.runFork);
      `,
      options: [{ deferredCallbacks: [], programConstructors: [] }],
    },
    {
      name: "a value built from a program sits below it",
      code: `
        export function start() { return runtime; }
        const settingsLayer = Layer.effect(Settings, loadSettings());
        const runtime = ManagedRuntime.make(settingsLayer);
      `,
    },
    {
      name: "a computed value below a statement that runs for its effect",
      code: `
        function sizeAtStart() { return size; }
        registry.set("first", 1);
        const size = registry.size;
        export default defineConfig({ size });
        const { port } = settings;
        enum Level { Low = port, High = port * 2 }
      `,
    },
  ],
  invalid: [],
});

ruleTester.run("prefer-values-above-functions: declarations that are not values", rule, {
  valid: [
    {
      name: "function forms below a function",
      code: `
        export function run() { return [arrow(), expression(), wrapped(), named()]; }
        const arrow = () => 1;
        const expression = function () { return 2; };
        const wrapped = Effect.fn(function* () { return 3; });
        const named = Effect.fn("named")(function* () { return 4; }) satisfies Named;
      `,
    },
    {
      name: "programs and layers built from programs below a function",
      code: `
        export function serve() { return [spanExport, newMsgId, reservePort, certificate, settingsLayer, pending, waited]; }
        const spanExport = Layer.unwrapEffect(Effect.gen(function* () { return Layer.empty; }).pipe(Effect.orDie));
        const exportDiagnostics = Layer.effectDiscard(Effect.sync(() => diag.setLogger(logger)));
        export const newMsgId = Effect.sync(() => MsgId.make("msg"));
        const reservePort = Effect.async<number>((resume) => { resume(Effect.succeed(80)); });
        const certificate = Effect.gen(function* () { return yield* FileSystem.FileSystem; }).pipe(Effect.scoped, Effect.orDie);
        export const settingsLayer = Layer.effect(Settings, loadSettings());
        const pending = Effect.tryPromise(() => fetch("/")) as Pending;
        const waited = Layer.scoped(Tag, Effect.suspend(() => acquire));
      `,
    },
    {
      name: "programConstructors names a call that builds a program",
      code: `
        export function start() { return task; }
        const task = Task.make(() => 1).pipe(Task.retry);
      `,
      options: [{ programConstructors: ["Task.make"] }],
    },
    {
      name: "a class, a const bound to a class and a namespace below a function",
      code: `
        export function fail() { return [new SettingsError(), new Cache(), Flags.debug]; }
        class SettingsError extends Error {}
        const Cache = class {} as CacheConstructor;
        namespace Flags { export const debug = false; }
      `,
    },
    {
      name: "types, interfaces and other ambient declarations below a function",
      code: `
        export function read(options: Options): Result { return lookup(options) + String(new Store()); }
        interface Options { readonly key: string }
        type Result = string;
        declare function lookup(options: Options): string;
        declare class Store {}
        declare namespace Flags { const debug: boolean; }
      `,
    },
    {
      name: "statements that declare nothing below a function",
      code: `
        function main() { return 1; }
        main();
        if (process.argv.length > 2) { main(); }
        export default main;
      `,
    },
    {
      name: "a default-exported expression below a function",
      code: `
        function rules() { return {}; }
        export default defineConfig({ rules: rules() });
      `,
    },
    {
      name: "imports, re-exports and export lists are not declarations",
      code: `
        import { helper } from "./helper.js";
        export function run() { return helper(); }
        export * from "./other.js";
        export { helper };
        import legacy = require("./legacy.js");
      `,
    },
  ],
  invalid: [],
});
