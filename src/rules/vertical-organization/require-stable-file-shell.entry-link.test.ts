/**
 * @file Covers the entry-point link of the file overview: which files need
 * one, which names satisfy it, and where its absence is reported.
 */

import * as tsParser from "@typescript-eslint/parser";
import { RuleTester } from "@typescript-eslint/rule-tester";
import { afterAll, describe, it } from "vitest";
import { requireStableFileShell as rule } from "./require-stable-file-shell.js";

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

const unlinked = `/** @file Opens and closes conversations. */`;
const missingLink = { messageId: "fileOverviewMissingEntryLink" } as const;
const exported = [{ entryLink: "exported" }] as const;

ruleTester.run("require-stable-file-shell: entry link", rule, {
  valid: [
    {
      name: "the default skips the check",
      code: `${unlinked}\nexport function openConversations() {}`,
    },
    {
      name: "the overview links an exported function",
      code: `/** @file Opens conversations. Start at {@link openConversations}. */\nexport function openConversations() {}`,
      options: exported,
    },
    {
      name: "the link may sit on a later line of the overview and below other links",
      code: `/**\n * @file Opens conversations for {@link Request}.\n * Start at {@link openConversations}.\n * @since 1.0.0\n */\nimport type { Request } from "./request";\nconst LIMIT = 1;\nexport const openConversations = (request: Request) => [request, LIMIT];`,
      options: exported,
    },
    {
      name: "linkcode and linkplain are links",
      code: `/** @file Opens conversations. Start at {@linkcode openConversations}. */\nexport function openConversations() {}`,
      options: exported,
    },
    {
      name: "linkplain is a link",
      code: `/** @file Opens conversations. Start at {@linkplain openConversations}. */\nexport function openConversations() {}`,
      options: exported,
    },
    {
      name: "a link may carry a member path or display text",
      code: `/** @file Runs the service. Start at {@link Service.run}, then {@link stop | stopping}. */\nexport class Service { static run() {} }\nexport function stop() {}`,
      options: exported,
    },
    {
      name: "a link may be spread over two lines",
      code: `/**\n * @file Runs the service. Start at {@link\n * Service}.\n */\nexport class Service {}`,
      options: exported,
    },
    {
      name: "a declaration exported by a specifier is an entry point",
      code: `/** @file Opens conversations. Start at {@link openConversations}. */\nfunction openConversations() {}\nexport { openConversations as open };`,
      options: exported,
    },
    {
      name: "a named default export is an entry point",
      code: `/** @file Runs the service. Start at {@link Service}. */\nexport default class Service {}`,
      options: exported,
    },
    {
      name: "a declaration exported as the default by name is an entry point",
      code: `/** @file Runs the service. Start at {@link main}. */\nconst main = () => 1;\nexport default main;`,
      options: exported,
    },
    {
      name: "an exported type is an entry point",
      code: `/** @file Defines the conversation records. Start at {@link Conversation}. */\ninterface Receipt { readonly id: string }\nexport interface Conversation { readonly receipt: Receipt }`,
      options: exported,
    },
    {
      name: "a type exported by a type specifier is an entry point",
      code: `/** @file Defines the conversation records. Start at {@link Conversation}. */\ninterface Conversation { readonly id: string }\nexport type { Conversation };`,
      options: exported,
    },
    { name: "a script without exports needs no link", code: `${unlinked}\nconst value = 1;\nconsole.log(value);`, options: exported },
    { name: "an empty export list needs no link", code: `${unlinked}\nexport {};`, options: exported },
    {
      name: "a barrel of re-exports needs no link",
      code: `${unlinked}\nimport value from "./value";\nexport * from "./all";\nexport { other } from "./other";\nexport { value };`,
      options: exported,
    },
    { name: "an anonymous default export has no name to link", code: `${unlinked}\nexport default function () {}`, options: exported },
    { name: "a default-exported expression has no name to link", code: `${unlinked}\nexport default { name: "config" };`, options: exported },
    {
      name: "entryLink off skips the check",
      code: `${unlinked}\nexport function openConversations() {}`,
      options: [{ entryLink: "off" }],
    },
  ],
  invalid: [
    {
      name: "an overview without a link is reported at its @file tag",
      code: `${unlinked}\nexport function openConversations() {}`,
      options: exported,
      output: null,
      errors: [{
        message: "The @file overview must say where to start reading with an inline {@link Name} to a declaration this file exports.",
        line: 1,
        column: 5,
        endLine: 1,
        endColumn: 10,
      }],
    },
    {
      name: "the report sits on the tag line of a multi-line overview",
      code: `// SPDX-License-Identifier: MIT\n/**\n * Shared notes.\n * @file Opens conversations.\n */\nexport const openConversations = () => 1;`,
      options: exported,
      output: null,
      errors: [{ ...missingLink, line: 4, column: 4, endLine: 4, endColumn: 9 }],
    },
    {
      name: "a link to an internal declaration does not name an entry point",
      code: `/** @file Opens conversations. Start at {@link decide}. */\nexport function openConversations() { return decide(); }\nfunction decide() {}`,
      options: exported,
      output: null,
      errors: [missingLink],
    },
    {
      name: "a link to an imported or unknown name does not name an entry point",
      code: `/** @file Opens conversations. See {@link Request} and {@link Missing}. */\nimport { Request } from "./request";\nexport function openConversations() { return Request; }`,
      options: exported,
      output: null,
      errors: [missingLink],
    },
    {
      name: "a link to a longer name does not name an entry point",
      code: `/** @file Opens conversations. Start at {@link openConversationsLater}. */\nexport function openConversations() {}`,
      options: exported,
      output: null,
      errors: [missingLink],
    },
    {
      name: "a block tag or bare name is not an inline link",
      code: `/**\n * @file Opens conversations. Start at openConversations, {@see openConversations},\n * {@linkopenConversations}, {@linked openConversations} and {@link}.\n * @link openConversations\n */\nexport function openConversations() {}`,
      options: exported,
      output: null,
      errors: [missingLink],
    },
    {
      name: "a link in another comment does not count",
      code: `${unlinked}\n/** Opens them. See {@link openConversations}. */\nexport function openConversations() {}`,
      options: exported,
      output: null,
      errors: [missingLink],
    },
    {
      name: "a file whose only named export is a specifier needs a link",
      code: `${unlinked}\nconst value = 1;\nexport { value };`,
      options: exported,
      output: null,
      errors: [missingLink],
    },
    {
      name: "a file whose only export is a type needs a link",
      code: `${unlinked}\nexport type Conversation = { readonly id: string };`,
      options: exported,
      output: null,
      errors: [missingLink],
    },
    {
      name: "a file with a default-exported local declaration needs a link",
      code: `${unlinked}\nconst main = () => 1;\nexport default main;`,
      options: exported,
      output: null,
      errors: [missingLink],
    },
    {
      name: "a missing overview reports only the overview",
      code: `export function openConversations() {}`,
      options: exported,
      output: null,
      errors: [{ messageId: "missingCanonicalFileOverview" }],
    },
  ],
});
