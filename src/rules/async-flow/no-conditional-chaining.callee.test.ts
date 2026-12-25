/**
 * @file Exercises optional or nullable parameters passed to a module-level callee, distinguishing a callee that resolves the absence from one that carries it further.
 */

import * as tsParser from "@typescript-eslint/parser";
import { RuleTester } from "@typescript-eslint/rule-tester";
import { afterAll, describe, it } from "vitest";
import { noConditionalChaining as rule } from "./no-conditional-chaining.js";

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

ruleTester.run("no-conditional-chaining: resolving callee", rule, {
  valid: [
    {
      // social-harness src/firewall.ts: the closure passes its optional timestamp to the module-level check.
      code: `
        export function firewall(rules: readonly FirewallRule[]) {
          const check = (message: Message, context: FirewallCtx, timestamp?: number) =>
            checkNormAndRules(rules, message, context, timestamp);
          return { check };
        }

        const checkNormAndRules = Effect.fn("check")(function* (
          rules: readonly FirewallRule[],
          message: Message,
          context: FirewallCtx,
          timestamp?: number,
        ) {
          const checkedAt = timestamp ?? (yield* Clock.currentTimeMillis);
          return checkNorm(context.instance, message, checkedAt);
        });
      `,
    },
    {
      // social-harness src/adapters/mcp/index.ts: the nullable principal is decoded where it arrives.
      code: `
        const decodePrincipal = Schema.decodeUnknown(Schema.parseJson(Participant));

        const checkSubscription = Effect.fnUntraced(function* (
          conversations: Conversations,
          principal: string | null,
          maxEvents: number,
        ) {
          const subscriber = yield* decodePrincipal(principal);
          return yield* readEventResult(conversations, subscriber, maxEvents);
        });
      `,
    },
    {
      code: `
        import { parseUserId } from "./user-id.js";

        function loadUser(id?: string) {
          return fetchUser(parseUserId(id));
        }
      `,
    },
    {
      code: `
        function loadUser(id?: string) {
          return fetchUser(id);
        }

        function fetchUser(id?: string) {
          if (id === undefined) return Effect.fail(new MissingUserIdError());
          return queryUser(id);
        }
      `,
    },
    {
      code: `
        const fetchUser = (id: string | null) => id?.trim() ?? "anonymous";
        const loadUser = (id: string | null) => fetchUser(id);
      `,
    },
    {
      code: `
        function fetchUser(id = "anonymous") {
          return queryUser(id);
        }

        function loadUser(id?: string) {
          return fetchUser(id);
        }
      `,
    },
    {
      code: `
        const fetchUser = Effect.fn(function* (id?: string) {
          return id ?? (yield* currentUserId);
        });

        function loadUser(id?: string) {
          return fetchUser(id);
        }
      `,
    },
    {
      code: `
        function loadUser(id?: string) {
          return fetchUser(id);
        }

        function fetchUser(id?: string) {
          return queryUser(parseUserId(id));
        }

        function parseUserId(id?: string) {
          return UserId(id);
        }
      `,
    },
    {
      code: `
        function fetchUser(id?: string) {
          if (id === undefined) return Effect.fail(new MissingUserIdError());
          return Effect.gen(function* () {
            return yield* queryUser(id);
          });
        }

        function loadUser(id?: string) {
          return fetchUser(id);
        }
      `,
    },
    {
      code: `
        class Users {
          load(id?: string) {
            return fetchUser(id);
          }
        }

        function fetchUser(this: Users | undefined, id?: string) {
          return id ?? "anonymous";
        }
      `,
    },
  ],
  invalid: [
    {
      // The callee carries the absence one call further, so the first function still starts a chain.
      code: `
        function loadUser(id?: string) {
          return fetchUser(id);
        }

        function fetchUser(id?: string) {
          return queryUser(id);
        }
      `,
      errors: [
        { messageId: "conditionalChaining", data: { name: "id" }, line: 2 },
        { messageId: "conditionalChaining", data: { name: "id" }, line: 6 },
      ],
    },
    {
      code: `
        function loadUser(id?: string) {
          return fetchUser(id);
        }

        function fetchUser(id: string) {
          return queryUser(id);
        }
      `,
      errors: [{ messageId: "conditionalChaining", data: { name: "id" }, line: 2 }],
    },
    {
      code: `
        function loadUser(tenant: string, id?: string) {
          return fetchUser(id, tenant);
        }

        function fetchUser(id: string, tenant?: string) {
          return tenant === undefined ? id : tenant + id;
        }
      `,
      errors: [{ messageId: "conditionalChaining", data: { name: "id" } }],
    },
    {
      code: `
        function loadUser(id?: string): string {
          return loadUser(id);
        }
      `,
      errors: [{ messageId: "conditionalChaining", data: { name: "id" } }],
    },
    {
      code: `
        function userLoader() {
          const fetchUser = (id?: string) => id ?? "anonymous";
          return (id?: string) => fetchUser(id);
        }
      `,
      errors: [{ messageId: "conditionalChaining", data: { name: "id" }, line: 4 }],
    },
    {
      code: `
        const fetchUser = memoize((id?: string) => id ?? "anonymous");

        function loadUser(id?: string) {
          return fetchUser(id);
        }
      `,
      errors: [{ messageId: "conditionalChaining", data: { name: "id" }, line: 4 }],
    },
    {
      code: `
        function fetchUser(tenant?: string, id?: string) {
          return (tenant ?? "") + (id ?? "anonymous");
        }

        function loadUser(tenants: readonly string[], id?: string) {
          return fetchUser(...tenants, id);
        }
      `,
      errors: [{ messageId: "conditionalChaining", data: { name: "id" }, line: 6 }],
    },
    {
      code: `
        function loadUser(id?: string) {
          return parseUserId(id);
        }
      `,
      errors: [{ messageId: "conditionalChaining", data: { name: "id" } }],
    },
    {
      code: `
        function loadUser(parseUserId: (id?: string) => string, id?: string) {
          return parseUserId(id);
        }
      `,
      errors: [{ messageId: "conditionalChaining", data: { name: "id" } }],
    },
    {
      // The callee carries the absence on from a function nested in it.
      code: `
        function loadUser(id?: string) {
          return fetchUser(id);
        }

        function fetchUser(id?: string) {
          return Effect.gen(function* () {
            return yield* queryUser(id);
          });
        }
      `,
      errors: [{ messageId: "conditionalChaining", data: { name: "id" }, line: 2 }],
    },
    {
      code: `
        const fetchUser = Effect.fn("fetchUser")(function* (id?: string) {
          return yield* Effect.forEach(tenants, (tenant) => queryUser(tenant, id));
        });

        const loadUser = (id?: string) => fetchUser(id);
      `,
      errors: [{ messageId: "conditionalChaining", data: { name: "id" }, line: 6 }],
    },
    {
      code: `
        let fetchUser = (id?: string) => id ?? "anonymous";
        fetchUser = queryUser;

        function loadUser(id?: string) {
          return fetchUser(id);
        }
      `,
      errors: [{ messageId: "conditionalChaining", data: { name: "id" }, line: 5 }],
    },
    {
      code: `
        function fetchUser(this: Users | undefined, id: string) {
          return id;
        }

        function loadUser(id?: string) {
          return fetchUser(id);
        }
      `,
      errors: [{ messageId: "conditionalChaining", data: { name: "id" }, line: 6 }],
    },
  ],
});
