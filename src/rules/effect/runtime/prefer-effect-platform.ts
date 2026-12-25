/**
 * @file Reports raw platform APIs where Effect platform services should be used.
 */

import { AST_NODE_TYPES, type TSESLint, type TSESTree } from "@typescript-eslint/utils";
import { createRule } from "../../utils/create-rule.js";
import { PRINCIPLE_URL } from "../../utils/principles.js";
import { PURE_EFFECT_NAMESPACES } from "../effect-namespaces.js";

const FS_MODULES = new Set(["fs", "node:fs", "fs/promises", "node:fs/promises"]);

const HTTP_MODULES = new Set(["http", "node:http", "https", "node:https"]);

const SQL_DRIVER_PATTERNS = [
  /^pg(\/|$)/,
  /^pg-promise(\/|$)/,
  /^mysql2?(\/|$)/,
  /^kysely(\/|$)/,
  /^drizzle-orm(\/|$)/,
  /^better-sqlite3(\/|$)/,
];

const CLI_LIB_PATTERNS = [/^yargs(\/|$)/, /^commander(\/|$)/];

const MESSAGE_ID_BY_TARGET = {
  argv: "rawArgv",
  cli: "rawCli",
  fetch: "rawFetch",
  fs: "rawFs",
  http: "rawHttp",
  sql: "rawSql",
} as const satisfies Record<Target, MessageId>;

/**
 * Enforces the `prefer-effect-platform` Agent Code Guard rule.
 */
export const preferEffectPlatform = createRule<
  [{ readonly disable?: readonly Target[] }],
  MessageId
>({
  name: "prefer-effect-platform",
  meta: {
    type: "problem",
    docs: {
      description:
        "Raw Node modules and third-party clients (fs, http, fetch, argv, sql, cli) bypass the typed Effect runtime; route through `@effect/platform` (or `@effect/sql` / `@effect/cli`) so the boundary stays validated.",
      url: PRINCIPLE_URL.VALIDATE_AT_BOUNDARY,
    },
    messages: {
      rawFs: "Raw `{{module}}` in an Effect file; use @effect/platform's FileSystem",
      rawHttp:
        "Raw `{{module}}` in an Effect file; use @effect/platform's HttpClient or HttpServer",
      rawArgv: "process.argv in an Effect file; use @effect/cli",
      rawFetch: "Bare fetch() in an Effect file; use @effect/platform's HttpClient",
      rawSql: "Raw SQL client `{{module}}` in an Effect file; use @effect/sql",
      rawCli: "Raw CLI library `{{module}}` in an Effect file; use @effect/cli",
    },
    schema: [
      {
        type: "object",
        properties: {
          disable: {
            type: "array",
            items: {
              type: "string",
              enum: ["fs", "http", "argv", "fetch", "sql", "cli"],
            },
            uniqueItems: true,
          },
        },
        additionalProperties: false,
      },
    ],
    fixable: undefined,
    hasSuggestions: false,
  },
  defaultOptions: [{}],
  create(context) {
    const [options] = context.options;
    const disabled = new Set<Target>(options?.disable ?? []);
    return platformListeners(context, disabled);
  },
});

function platformListeners(
  context: TSESLint.RuleContext<MessageId, [{ readonly disable?: readonly Target[] }]>,
  disabled: ReadonlySet<Target>,
): TSESLint.RuleListener {
  const scan: PlatformScan = { foundEffectImport: false, pending: [] };
  const targetEnabled = (target: Target): boolean => !disabled.has(target);

  return {
    ImportDeclaration(node) {
      const source = node.source.value;
      if (typeof source !== "string") {
        return;
      }
      if (isEffectRuntimeImport(node)) {
        scan.foundEffectImport = true;
        return;
      }
      const target = targetForImportSource(source);
      if (target !== null && targetEnabled(target)) {
        scan.pending.push({ node, target, module: source });
      }
    },
    MemberExpression(node) {
      if (isProcessArgvAccess(node) && targetEnabled("argv")) {
        scan.pending.push({ node, target: "argv", module: "process.argv" });
      }
    },
    CallExpression(node) {
      if (isBareFetchCall(node) && targetEnabled("fetch")) {
        scan.pending.push({ node, target: "fetch", module: "fetch" });
      }
    },
    "Program:exit"() {
      if (!scan.foundEffectImport) {
        return;
      }
      for (const { node, target, module } of scan.pending) {
        context.report({
          node,
          messageId: MESSAGE_ID_BY_TARGET[target],
          data: { module },
        });
      }
    },
  };
}

type Target = "fs" | "http" | "argv" | "fetch" | "sql" | "cli";

function isBareFetchCall(node: TSESTree.CallExpression): boolean {
  return node.callee.type === AST_NODE_TYPES.Identifier && node.callee.name === "fetch";
}

function isProcessArgvAccess(node: TSESTree.MemberExpression): boolean {
  if (node.computed) {
    return false;
  }
  if (node.object.type !== AST_NODE_TYPES.Identifier) {
    return false;
  }
  if (node.object.name !== "process") {
    return false;
  }
  if (node.property.type !== AST_NODE_TYPES.Identifier) {
    return false;
  }
  return node.property.name === "argv";
}

function targetForImportSource(source: string): Target | null {
  if (FS_MODULES.has(source)) {
    return "fs";
  }
  if (HTTP_MODULES.has(source)) {
    return "http";
  }
  if (SQL_DRIVER_PATTERNS.some((p) => p.test(source))) {
    return "sql";
  }
  if (CLI_LIB_PATTERNS.some((p) => p.test(source))) {
    return "cli";
  }
  return null;
}

function isEffectRuntimeImport(node: TSESTree.ImportDeclaration): boolean {
  const source = node.source.value;
  if (typeof source !== "string") {
    return false;
  }
  if (source.startsWith("@effect/")) {
    return true;
  }
  if (source !== "effect") {
    return false;
  }
  if (node.specifiers.length === 0) {
    return true;
  }
  return node.specifiers.some(isEffectfulImportSpecifier);
}

function isEffectfulImportSpecifier(specifier: TSESTree.ImportClause): boolean {
  if (specifier.type === AST_NODE_TYPES.ImportNamespaceSpecifier) {
    return true;
  }
  if (specifier.type === AST_NODE_TYPES.ImportDefaultSpecifier) {
    return true;
  }
  const imported = specifier.imported;
  if (imported.type !== AST_NODE_TYPES.Identifier) {
    return true;
  }
  return !PURE_EFFECT_NAMESPACES.has(imported.name);
}

type MessageId = "rawFs" | "rawHttp" | "rawArgv" | "rawFetch" | "rawSql" | "rawCli";

interface PlatformScan {
  foundEffectImport: boolean;
  readonly pending: Pending[];
}

interface Pending {
  readonly node: TSESTree.Node;
  readonly target: Target;
  readonly module: string;
}
