/**
 * @file Collects syntax-rule matrices for nullish aliases, optional properties, class modifiers, parameter defaults, and assertion rationales.
 */

import * as tsParser from "@typescript-eslint/parser";
import { RuleTester } from "@typescript-eslint/rule-tester";
import { afterAll, describe, it } from "vitest";
import { requireAssertionRationale } from "./assertions.js";
import { noPrivateIdentifiers, noRedundantPublic, noStaticThis } from "./classes.js";
import { noUnsafeParameterDefaults } from "./expressions.js";
import { noNullishTypeAliases, preferOptionalOverUndefinedUnion } from "./type-shape.js";

RuleTester.afterAll = afterAll;
RuleTester.it = it;
RuleTester.itOnly = it.only;
RuleTester.describe = describe;

const ruleTester = new RuleTester({
  languageOptions: {
    parser: tsParser,
    parserOptions: { ecmaVersion: 2022, sourceType: "module" },
  },
});

ruleTester.run("no-nullish-type-aliases", noNullishTypeAliases, {
  valid: [
    "type UserName = string;",
    "interface User { name: string | null; }",
    "const value: string | undefined = undefined;",
  ],
  invalid: [
    {
      code: "type UserName = string | null;",
      errors: [{ messageId: "nullishAlias" }],
    },
    {
      code: "type Input = string | (number | undefined);",
      errors: [{ messageId: "nullishAlias" }],
    },
  ],
});

ruleTester.run("prefer-optional-over-undefined-union", preferOptionalOverUndefinedUnion, {
  valid: [
    "interface Input { value?: string; }",
    "function read(value?: string): void { void value; }",
    "class Store { value?: string; }",
  ],
  invalid: [
    {
      code: "interface Input { value: string | undefined; }",
      errors: [{ messageId: "preferOptional" }],
    },
    {
      code: "function read(value: string | undefined): void { void value; }",
      errors: [{ messageId: "preferOptional" }],
    },
    {
      code: "class Store { value: string | undefined; }",
      errors: [{ messageId: "preferOptional" }],
    },
    {
      code: "class Store { accessor value: string | undefined; }",
      errors: [{ messageId: "preferOptional" }],
    },
    {
      code: "abstract class Store { abstract value: string | undefined; }",
      errors: [{ messageId: "preferOptional" }],
    },
    {
      code: "function read(value: string | undefined = undefined): void { void value; }",
      errors: [{ messageId: "preferOptional" }],
    },
    {
      code: "type Reader = (value: string | undefined) => void;",
      errors: [{ messageId: "preferOptional" }],
    },
    {
      code: "interface Reader { (value: string | undefined): void; }",
      errors: [{ messageId: "preferOptional" }],
    },
    {
      code: "interface Reader { read(value: string | undefined): void; }",
      errors: [{ messageId: "preferOptional" }],
    },
    {
      code: "function read({ value }: { value: string } | undefined): void { void value; }",
      errors: [{ messageId: "preferOptional" }],
    },
  ],
});

ruleTester.run("no-static-this", noStaticThis, {
  valid: [
    "class Store { static value = 1; static read(): number { return Store.value; } }",
    "class Store { read(): Store { return this; } }",
  ],
  invalid: [
    {
      code: "class Store { static value = 1; static read(): number { return this.value; } }",
      errors: [{ messageId: "staticThis" }],
    },
    {
      code: "class Store { static build = (): typeof Store => this; }",
      errors: [{ messageId: "staticThis" }],
    },
    {
      code: "class Store { static value = 1; static { this.value = 2; } }",
      errors: [{ messageId: "staticThis" }],
    },
  ],
});

ruleTester.run("no-private-identifiers", noPrivateIdentifiers, {
  valid: ["class Store { private value = 1; }"],
  invalid: [
    {
      code: "class Store { #value = 1; }",
      errors: [{ messageId: "privateIdentifier" }],
    },
  ],
});

ruleTester.run("no-redundant-public", noRedundantPublic, {
  valid: [
    "class Store { value = 1; read(): number { return this.value; } }",
    "class Store { private value = 1; }",
    "class Store { constructor(public value: number) {} }",
    "abstract class Store { abstract value: number; abstract read(): number; }",
  ],
  invalid: [
    {
      code: "class Store { public value = 1; }",
      errors: [{ messageId: "redundantPublic" }],
    },
    {
      code: "class Store { public read(): number { return 1; } }",
      errors: [{ messageId: "redundantPublic" }],
    },
    {
      code: "class Store { constructor(public readonly value: number) {} }",
      errors: [{ messageId: "redundantPublic" }],
    },
    {
      code: "class Store { public accessor value = 1; }",
      errors: [{ messageId: "redundantPublic" }],
    },
    {
      code: "abstract class Store { public abstract value: number; }",
      errors: [{ messageId: "redundantPublic" }],
    },
    {
      code: "abstract class Store { public abstract read(): number; }",
      errors: [{ messageId: "redundantPublic" }],
    },
  ],
});

ruleTester.run("no-unsafe-parameter-defaults", noUnsafeParameterDefaults, {
  valid: [
    "function read(value = 1): number { return value; }",
    "function read({ value = 1 }: { value?: number } = {}): number { return value; }",
    "function read(values: readonly number[] = []): number { return values.length; }",
    "function read({ value: localValue }: { value: string }): string { return localValue; }",
    "function read({ value: localValue = 1 }: { value?: number } = {}): number { return localValue; }",
    `const sendMessage = Effect.fnUntraced(function* (
      conversations: Conversations,
      { conversationId, message: fields }: SendInput,
    ) {
      return yield* conversations.send(conversationId, fields);
    });`,
    "const read = ({ default: fallback, ...rest }: Options) => [fallback, rest];",
    "class Reader { read({ value: localValue }: { value: string }): string { return localValue; } }",
    "function read(): void { const { value = load() } = source; use(value); }",
    `function readEventResult({ conversationId, after: cursor }: ReadInput): EventQuery {
      return { conversationId, cursor };
    }`,
  ],
  invalid: [
    {
      code: "function read(value = load()): unknown { return value; }",
      errors: [{ messageId: "sideEffect" }],
    },
    {
      code: "function read({ value }: { value: number } = { value: 1 }): number { return value; }",
      errors: [{ messageId: "destructuringDefault" }],
    },
    {
      code: "function read(value = source.current): unknown { return value; }",
      errors: [{ messageId: "sideEffect" }],
    },
    {
      code: "function read({ user: { name } }: { user: { name: string } }): string { return name; }",
      errors: [{ messageId: "nestedDestructuring" }],
    },
    {
      code: "function read({ [key]: value }: Record<string, string>): string { return value; }",
      errors: [{ messageId: "computedDestructuring" }],
    },
    {
      code: "function read({ 'value': localValue }: { value: string }): string { return localValue; }",
      errors: [{ messageId: "computedDestructuring" }],
    },
    {
      code: "function read({ value: localValue = load() }: { value?: string }): string { return localValue; }",
      errors: [{ messageId: "sideEffect" }],
    },
    {
      code: "function read({ value: [first] }: { value: string[] }): string { return first; }",
      errors: [{ messageId: "nestedDestructuring" }],
    },
    {
      code: "function read({ user: { name } = {} }: { user?: { name?: string } }): unknown { return name; }",
      errors: [{ messageId: "nestedDestructuring" }],
    },
    {
      code: "function read({ 1: first }: readonly string[]): string { return first; }",
      errors: [{ messageId: "computedDestructuring" }],
    },
    {
      code: "function read({ value: localValue = load() }: { value?: string } = {}): unknown { return localValue; }",
      errors: [{ messageId: "sideEffect" }],
    },
    {
      code: "function read({ value = load() }: { value?: string } = {}): unknown { return value; }",
      errors: [{ messageId: "sideEffect" }],
    },
    {
      code: "function read([first = load()]: readonly string[] = []): unknown { return first; }",
      errors: [{ messageId: "sideEffect" }],
    },
  ],
});

ruleTester.run("require-assertion-rationale", requireAssertionRationale, {
  valid: [
    "const mode = 'strict' as const;",
    `const value = (
      // Safe because the boundary validated this value.
      input as string
    );`,
    `const value = (
      // Invariant guarantees the collection is non-empty.
      input!
    );`,
    `const value = (
      /* Safe because the boundary validated this value. */
      (input as { readonly id: string }).id
    );`,
    `expect(
      /* Safe because the test fixture establishes this asserted shape. */
      (input as { readonly id: string }).id,
    );`,
    `const value = (
      /* Invariant guarantees the optional value is present. */
      (input!).length
    );`,
    `/* Safe because the test fixture establishes this asserted shape. */
    (
      input as { mutable: boolean }
    ).mutable = true;`,
  ],
  invalid: [
    {
      code: "const value = input as string;",
      errors: [{ messageId: "rationale" }],
    },
    {
      code: "const value = <string>input;",
      errors: [{ messageId: "rationale" }],
    },
    {
      code: "const value = input!;",
      errors: [{ messageId: "rationale" }],
    },
    {
      code: "// cast\nconst value = input as string;",
      errors: [{ messageId: "rationale" }],
    },
    {
      code: `/* Safe because the boundary validated this value. */
        consume((input as string).length);`,
      errors: [{ messageId: "rationale" }],
    },
    {
      code: `const value = (
        /* Safe because the boundary validated this value. */
        consume(input as string)
      );`,
      errors: [{ messageId: "rationale" }],
    },
    {
      code: `/* Safe because the boundary validated this value. */

        (input as string).length;`,
      errors: [{ messageId: "rationale" }],
    },
  ],
});
