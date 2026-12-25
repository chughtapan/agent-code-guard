/**
 * @file Covers stepdown ordering for a `const` bound to a program: an Effect
 * or a Layer built from a function or from another call is ordered like the
 * functions that read it.
 */

import { preferStepdownFunctionOrder as rule } from "./prefer-stepdown-function-order.js";
import { stepdownRuleTester } from "./test-support/stepdown.js";

const ruleTester = stepdownRuleTester();

ruleTester.run("prefer-stepdown-function-order: programs", rule, {
  valid: [
    {
      name: "social-harness main.ts: layers sit below the function that reads them, in reading order",
      code: `
        const serve = Effect.fn("serve")(function* () { return yield* Layer.launch(spanExport); });
        const spanExport = Layer.unwrapEffect(
          Effect.gen(function* () { return Layer.empty.pipe(Layer.provide(exportDiagnostics)); }).pipe(Effect.orDie),
        );
        const exportDiagnostics = Layer.effectDiscard(Effect.sync(() => diag.setLogger(logger)));
      `,
    },
    {
      name: "social-harness messages.ts: exported programs among the exported functions, above the helper they share",
      code: `
        export function senderRole(sender: Participant) { return sender === "server" ? "server" : "client"; }
        export const newMsgId = Effect.sync(() => MsgId.make(randomPart()));
        export const newConversationId = Effect.sync(() => decode(randomPart()));
        function randomPart() { return "random"; }
      `,
    },
    {
      name: "a program sits below the only function that reads it",
      code: `
        function poppyAgent() { return Effect.flatMap(certificate, serveWith); }
        const certificate = Effect.gen(function* () { return yield* makeDirectory(); }).pipe(Effect.scoped);
        function makeDirectory() { return Effect.succeed("/tmp"); }
      `,
    },
    {
      name: "a layer the module evaluates from a const function keeps that function above it",
      code: `
        const loadSettings = Effect.fn("loadSettings")(function* () { return "settings"; });
        export const settingsLayer = Layer.effect(Settings, loadSettings());
        export function startupError() { return "startup"; }
      `,
    },
    {
      name: "a program two functions read may sit anywhere among them",
      code: `
        const reservePort = Effect.async<number>((resume) => { resume(Effect.succeed(80)); });
        function first() { return reservePort; }
        function second() { return reservePort; }
      `,
    },
    {
      name: "data built without a function or a call is not a program",
      code: `
        const ready = Effect.succeed(1);
        const named = Effect.promise(fetchSettings);
        let current = Effect.sync(() => 1);
        export function start() { return [ready, named, current]; }
      `,
    },
    {
      name: "programConstructors replaces the default constructors",
      code: `
        const program = Effect.gen(function* () { return 1; });
        export function start() { return program; }
      `,
      options: [{ programConstructors: [] }],
    },
  ],
  invalid: [
    {
      name: "a program above the only function that reads it",
      code: `
        const certificate = Effect.gen(function* () { return "certificate"; });
        function poppyAgent() { return certificate; }
      `,
      errors: [{ message: "poppyAgent must precede its direct local callee certificate in the internal story band." }],
      output: null,
    },
    {
      name: "a piped layer above the program it is the only reader of",
      code: `
        const exportDiagnostics = Layer.effectDiscard(Effect.sync(() => diag.setLogger(logger)));
        const spanExport = Layer.unwrapEffect(Effect.gen(function* () { return exportDiagnostics; })).pipe(Layer.orDie);
      `,
      errors: [{ message: "spanExport must precede its direct local callee exportDiagnostics in the internal story band." }],
      output: null,
    },
    {
      name: "an exported program below an internal function no earlier function reads it from",
      code: `
        function randomPart() { return "random"; }
        export const newMsgId = Effect.sync(() => MsgId.make(randomPart()));
      `,
      errors: [{
        message: "newMsgId belongs to the exported story band, which must precede an earlier internal declaration.",
      }],
      output: null,
    },
    {
      name: "programConstructors names further constructors",
      code: `
        const task = Task.make(() => 1);
        function start() { return task; }
      `,
      options: [{ programConstructors: ["Task.make"] }],
      errors: [{ message: "start must precede its direct local callee task in the internal story band." }],
      output: null,
    },
  ],
});
