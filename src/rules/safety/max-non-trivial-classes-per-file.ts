/**
 * @file Limits ordinary classes per file while exempting configured tag-class
 * factories to separate data declarations from implementations.
 */

import { AST_NODE_TYPES, type TSESTree } from "@typescript-eslint/utils";
import { createRule } from "../utils/create-rule.js";
import { PRINCIPLE_URL } from "../utils/principles.js";

const DEFAULT_MAX = 1;

const EXTEND_SUFFIX = ".extend";

// Default exemption list covers Effect's tag-class factories. Override
// via the `factories` rule option to add custom factories from other
// frameworks.
const DEFAULT_TAG_CLASS_FACTORIES: readonly string[] = [
  "Data.TaggedError",
  "Data.TaggedClass",
  "Data.Class",
  "Data.Error",
  "Schema.Class",
  "Schema.TaggedClass",
  "Schema.TaggedError",
  "Schema.TaggedRequest",
  "Context.Tag",
  "Context.Reference",
  "Effect.Service",
  "Effect.Tag",
];

/**
 * Enforces the `max-non-trivial-classes-per-file` Agent Code Guard rule.
 */
export const maxNonTrivialClassesPerFile = createRule<Options, "tooMany">({
  name: "max-non-trivial-classes-per-file",
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Discipline corollary: cap non-trivial classes per file; tag-class factories are exempt so the limit reads the codebase the way the architect designed it.",
      url: PRINCIPLE_URL.DISCIPLINE,
    },
    messages: {
      tooMany:
        "File defines {{count}} non-trivial classes; max is {{max}}. Classes extending configured tag-class factories are exempt — split real implementations across files.",
    },
    schema: [
      {
        type: "object",
        properties: {
          max: { type: "integer", minimum: 1 },
          factories: {
            type: "array",
            items: { type: "string", minLength: 1 },
            uniqueItems: true,
          },
        },
        additionalProperties: false,
      },
    ],
    fixable: undefined,
    hasSuggestions: false,
  },
  defaultOptions: [{ max: DEFAULT_MAX, factories: DEFAULT_TAG_CLASS_FACTORIES }],
  create(context, [options]) {
    const max = options?.max ?? DEFAULT_MAX;
    const factories = new Set(options?.factories ?? DEFAULT_TAG_CLASS_FACTORIES);
    const offenders: Array<TSESTree.ClassDeclaration | TSESTree.ClassExpression> = [];

    const exemptClassNames = new Set<string>();

    const visit = (node: TSESTree.ClassDeclaration | TSESTree.ClassExpression): void => {
      if (!extendsTagClassFactory(node, factories, exemptClassNames)) {
        offenders.push(node);
        return;
      }
      if (node.type === AST_NODE_TYPES.ClassDeclaration && node.id !== null) {
        exemptClassNames.add(node.id.name);
      }
    };

    return {
      ClassDeclaration: visit,
      ClassExpression: visit,
      "Program:exit"() {
        if (offenders.length <= max) {
          return;
        }
        for (const node of offenders.slice(max)) {
          context.report({
            node,
            messageId: "tooMany",
            data: { count: offenders.length, max },
          });
        }
      },
    };
  },
});

type Options = readonly [{ readonly max?: number; readonly factories?: readonly string[] }?];

function extendsTagClassFactory(
  node: TSESTree.ClassDeclaration | TSESTree.ClassExpression,
  factories: ReadonlySet<string>,
  exemptClassNames: ReadonlySet<string>,
): boolean {
  if (node.superClass === null) {
    return false;
  }
  const factory = factoryMemberName(node.superClass);
  if (factory === null) {
    return false;
  }
  return factories.has(factory) || extendsExemptClass(factory, exemptClassNames);
}

// `Base.extend` is a factory when `Base` is an exempt class declared earlier
// in the file.
function extendsExemptClass(factory: string, exemptClassNames: ReadonlySet<string>): boolean {
  if (!factory.endsWith(EXTEND_SUFFIX)) {
    return false;
  }
  return exemptClassNames.has(factory.slice(0, -EXTEND_SUFFIX.length));
}

function factoryMemberName(node: TSESTree.Expression): string | null {
  let current: TSESTree.Expression | TSESTree.Super = node;
  while (current.type === AST_NODE_TYPES.CallExpression) {
    current = current.callee;
  }
  if (current.type !== AST_NODE_TYPES.MemberExpression) {
    return null;
  }
  if (current.computed) {
    return null;
  }
  if (current.object.type !== AST_NODE_TYPES.Identifier) {
    return null;
  }
  if (current.property.type !== AST_NODE_TYPES.Identifier) {
    return null;
  }
  return `${current.object.name}.${current.property.name}`;
}
