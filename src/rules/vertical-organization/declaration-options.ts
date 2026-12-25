/**
 * @file Defines the options shared by the rules built on the declaration
 * graph: which calls wrap a function, which keep a callback for later and
 * which build a program.
 */

import type { GraphOptions } from "./declaration-model.js";

const DEFAULT_FUNCTION_WRAPPERS: readonly string[] = ["Effect.fn", "Effect.fnUntraced"];

const DEFAULT_DEFERRED_CALLBACKS: readonly string[] = [...DEFAULT_FUNCTION_WRAPPERS, "Effect.gen"];

const DEFAULT_PROGRAM_CONSTRUCTORS: readonly string[] = [
  "Effect.gen",
  "Effect.sync",
  "Effect.async",
  "Effect.suspend",
  "Effect.promise",
  "Effect.tryPromise",
  "Layer.effect",
  "Layer.effectDiscard",
  "Layer.scoped",
  "Layer.scopedDiscard",
  "Layer.unwrapEffect",
  "Layer.unwrapScoped",
];

/** JSON-schema properties for {@link GraphRuleOptions}. */
export const GRAPH_OPTION_PROPERTIES = {
  functionWrappers: { type: "array", items: { type: "string", minLength: 1 }, uniqueItems: true },
  deferredCallbacks: { type: "array", items: { type: "string", minLength: 1 }, uniqueItems: true },
  programConstructors: { type: "array", items: { type: "string", minLength: 1 }, uniqueItems: true },
  lazyBodies: { type: "boolean" },
} as const;

/**
 * Resolves rule options into the graph's wrapper names, applying the defaults.
 *
 * @param options Options as written in the lint configuration.
 * @returns Wrapper names and the laziness of wrapped generator bodies.
 */
export function graphOptions(options?: GraphRuleOptions): GraphOptions {
  return {
    functionWrappers: namesOr(DEFAULT_FUNCTION_WRAPPERS, options?.functionWrappers),
    deferredCallbacks: namesOr(DEFAULT_DEFERRED_CALLBACKS, options?.deferredCallbacks),
    programConstructors: namesOr(DEFAULT_PROGRAM_CONSTRUCTORS, options?.programConstructors),
    lazyBodies: options?.lazyBodies ?? true,
  };
}

function namesOr(defaults: readonly string[], configured?: readonly string[]): ReadonlySet<string> {
  return new Set(configured ?? defaults);
}

/** The options a rule accepts to describe function wrappers and program constructors. */
export interface GraphRuleOptions {
  readonly functionWrappers?: readonly string[];
  readonly deferredCallbacks?: readonly string[];
  readonly programConstructors?: readonly string[];
  readonly lazyBodies?: boolean;
}
