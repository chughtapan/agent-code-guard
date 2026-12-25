/**
 * @file Covers the stepdown layouts that module evaluation order forces: the
 * functions an export evaluates while the module loads, and callees that
 * cannot move below their caller.
 */

import { preferStepdownFunctionOrder as rule } from "./prefer-stepdown-function-order.js";
import { stepdownRuleTester } from "./test-support/stepdown.js";

const ruleTester = stepdownRuleTester();

ruleTester.run("prefer-stepdown-function-order: load order", rule, {
  valid: [
    {
      name: "social-harness settings.ts: the loader an exported layer calls at load leads the exported functions",
      code: `
        const loadSettings = Effect.fn("loadSettings")(function* () { return yield* read(); });
        class Settings extends Context.Tag("Settings")<Settings, string>() {}
        export const settingsLayer = Layer.effect(Settings, loadSettings());
        export function startupError() { return "startup"; }
        function read() { return Effect.succeed("value"); }
      `,
    },
    {
      name: "every const function an exported value runs at load may sit above the exported functions",
      code: `
        const build = () => new Set(rows());
        const rows = () => ["a", "b"];
        export const table = build();
        export function lookup(key: string) { return table.has(key); }
      `,
    },
    {
      name: "a const function an internal value runs at load may sit above the exported functions, with the value",
      code: `
        const build = () => new Set(["a"]);
        const table = build();
        export function lookup(key: string) { return table.has(key); }
      `,
    },
    {
      name: "a const function an exported function needs through a value may sit above it",
      code: `
        const backoff = () => ({ times: 3 });
        const POLICY = backoff();
        export function run() { return fetchUser(); }
        export const fetchUser = Effect.fn("fetchUser")(function* () { return 1; }, Effect.retry(POLICY));
      `,
    },
    {
      name: "a const function a statement run for its effect calls may sit above the exported functions",
      code: `
        const register = () => registry.set("a", 1);
        register();
        export function size() { return registry.size; }
      `,
    },
    {
      name: "imports, constants and schemas, an exported entry function, then helpers",
      code: `
        import { Effect, Schema } from "effect";
        const DEFAULT_PORT = 80;
        export const Settings = Schema.Struct({ port: Schema.Number });
        const decodeSettings = Schema.decodeUnknown(Settings);
        enum Mode { Strict, Loose }
        export const readSettings = Effect.fn("readSettings")(function* (input: unknown) {
          const settings = yield* decodeSettings(input);
          return withDefaults(settings);
        });
        function withDefaults(settings: Settings) {
          return { port: settings.port || DEFAULT_PORT, mode: modeOf(settings) };
        }
        const modeOf = (settings: Settings) => (settings.port > 0 ? Mode.Strict : Mode.Loose);
        interface Settings { readonly port: number }
      `,
    },
    {
      name: "values at the top do not start the internal band for the exported functions below them",
      code: `
        const LIMIT = 3;
        const handlers = { limit: () => LIMIT };
        let calls = 0;
        export const double = () => limit() * 2;
        export function limit() { calls += 1; return handlers.limit(); }
      `,
    },
    {
      name: "a const function an exported class evaluates at load may sit above the exported functions",
      code: `
        const base = () => class {};
        export class Service extends base() {}
        export function service() { return new Service(); }
      `,
    },
    {
      name: "a const function its own caller's wrapper evaluates at load stays above the caller",
      code: `
        const recover = () => "recovered";
        export const run = Effect.fn("run")(function* () { return "ran"; }, Effect.catchAll(recover));
      `,
    },
    {
      name: "a const function an earlier value evaluates at load stays above its caller",
      code: `
        const format = (value: string) => value.trim();
        const DEFAULT_LABEL = format(" none ");
        function label(value?: string) { return value === undefined ? DEFAULT_LABEL : format(value); }
      `,
    },
    {
      name: "a const function a value inside the caller's cycle evaluates at load stays above the cycle",
      code: `
        const helper = () => "value";
        function first(): string { helper(); return second(); }
        const PINNED = helper();
        function second(): string { return first() + PINNED; }
      `,
    },
    {
      name: "lazyBodies false follows a wrapped generator body at load",
      options: [{ lazyBodies: false }],
      code: `
        const read = () => "value";
        const loadSettings = Effect.fn("loadSettings")(function* () { return read(); });
        export const settingsLayer = Layer.effect(Settings, loadSettings());
        export function startupError() { return read(); }
      `,
    },
    {
      name: "deferredCallbacks replaces the calls that keep a callback for later",
      options: [{ deferredCallbacks: [] }],
      code: `
        const loadSettings = Effect.fn("loadSettings")(function* () { return "settings"; });
        export const settings = Effect.gen(function* () { return yield* loadSettings(); });
        export function startupError() { return "startup"; }
      `,
    },
  ],
  invalid: [
    {
      name: "a function an export only names in a deferred callback is not held above it",
      code: `
        const loadSettings = Effect.fn("loadSettings")(function* () { return "settings"; });
        export const settings = Effect.gen(function* () { return yield* loadSettings(); });
        export function startupError() { return "startup"; }
      `,
      errors: [{
        message: "settings belongs to the exported story band, which must precede an earlier internal declaration.",
      }, {
        message: "startupError belongs to the exported story band, which must precede an earlier internal declaration.",
      }],
      output: null,
    },
    {
      name: "a hoisted function an exported value runs at load can sit below it, so it stays internal",
      code: `
        function build() { return new Set(["a"]); }
        export const table = build();
        export function lookup(key: string) { return table.has(key); }
      `,
      errors: [{
        message: "lookup belongs to the exported story band, which must precede an earlier internal declaration.",
      }],
      output: null,
    },
    {
      name: "an internal function holds nothing above it, so the function it evaluates at load stays internal",
      code: `
        const recover = () => "recovered";
        const run = Effect.fn("run")(function* () { return "ran"; }, Effect.catchAll(recover));
        export function start() { return run(); }
      `,
      errors: [{
        message: "start belongs to the exported story band, which must precede an earlier internal declaration.",
      }],
      output: null,
    },
    {
      name: "a function below the export that names it stays internal",
      code: `
        export const rule = createRule({ create() { return listeners(); } });
        const listeners = () => ({ Program() { return report(); } });
        const report = () => "reported";
        export function other() { return "other"; }
      `,
      errors: [{
        message: "other belongs to the exported story band, which must precede an earlier internal declaration.",
      }],
      output: null,
    },
    {
      name: "an export that reaches itself at load is still banded",
      code: `
        function step() { return "value"; }
        const helper = () => run;
        export const run = Effect.fn("run")(function* () { return step(); }, helper());
      `,
      errors: [{
        message: "run belongs to the exported story band, which must precede an earlier internal declaration.",
      }],
      output: null,
    },
    {
      name: "an exported type holds no function above it",
      code: `
        const build = () => new Set(["a"]);
        export type Table = ReturnType<typeof build>;
        export function lookup(table: Table) { return table.has("a") ? build() : table; }
      `,
      errors: [{ messageId: "declarationOutOfStoryBand" }],
      output: null,
    },
    {
      name: "what a lazy body calls is not evaluated at load",
      code: `
        const read = () => "value";
        const loadSettings = Effect.fn("loadSettings")(function* () { return read(); });
        export const settingsLayer = Layer.effect(Settings, loadSettings());
        export function startupError() { return read(); }
      `,
      errors: [{
        message: "settingsLayer belongs to the exported story band, which must precede an earlier internal declaration.",
      }, {
        message: "startupError belongs to the exported story band, which must precede an earlier internal declaration.",
      }],
      output: null,
    },
    {
      name: "a function held above an export keeps its internal band for call order",
      code: `
        const read = () => "value";
        const loadSettings = Effect.fn("loadSettings")(function* () { return read(); });
        export const settingsLayer = Layer.effect(Settings, loadSettings());
      `,
      errors: [
        { message: "loadSettings must precede its direct local callee read in the internal story band." },
        { message: "settingsLayer belongs to the exported story band, which must precede an earlier internal declaration." },
      ],
      output: null,
    },
    {
      name: "a hoisted function declaration is never held above its caller",
      code: `
        function format(value: string) { return value.trim(); }
        const DEFAULT_LABEL = format(" none ");
        function label(value?: string) { return value === undefined ? DEFAULT_LABEL : format(value); }
      `,
      errors: [{ message: "label must precede its direct local callee format in the internal story band." }],
      output: null,
    },
    {
      name: "a value below the caller does not hold the callee above it",
      code: `
        const format = (value: string) => value.trim();
        function label(value: string) { return format(value); }
        const DEFAULT_LABEL = format(" none ");
      `,
      errors: [{ message: "label must precede its direct local callee format in the internal story band." }],
      output: null,
    },
    {
      name: "a value that names another function does not hold the callee",
      code: `
        const format = (value: string) => value.trim();
        const other = () => "other";
        const DEFAULT_LABEL = other();
        function label(value: string) { return format(value) + DEFAULT_LABEL + other(); }
      `,
      errors: [{ message: "label must precede its direct local callee format in the internal story band." }],
      output: null,
    },
  ],
});
