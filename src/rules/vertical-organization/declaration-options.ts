/**
 * @file Defines the options shared by the rules built on the declaration
 * graph: which calls wrap a function and which keep a callback for later.
 */

import type { GraphOptions } from "./declaration-model.js";

/**
 * Resolves rule options into the graph's wrapper names, applying the defaults.
 *
 * @param options Options as written in the lint configuration.
 * @returns Wrapper names and the laziness of wrapped generator bodies.
 */
export function graphOptions(options?: GraphRuleOptions): GraphOptions {
  return {
    functionWrappers: new Set(options?.functionWrappers ?? DEFAULT_FUNCTION_WRAPPERS),
    deferredCallbacks: new Set(options?.deferredCallbacks ?? DEFAULT_DEFERRED_CALLBACKS),
    lazyBodies: options?.lazyBodies ?? true,
  };
}

/** The options a rule accepts to describe function wrappers. */
export interface GraphRuleOptions {
  readonly functionWrappers?: readonly string[];
  readonly deferredCallbacks?: readonly string[];
  readonly lazyBodies?: boolean;
}

const DEFAULT_FUNCTION_WRAPPERS: readonly string[] = ["Effect.fn", "Effect.fnUntraced"];
const DEFAULT_DEFERRED_CALLBACKS: readonly string[] = [...DEFAULT_FUNCTION_WRAPPERS, "Effect.gen"];

/** JSON-schema properties for {@link GraphRuleOptions}. */
export const GRAPH_OPTION_PROPERTIES = {
  functionWrappers: { type: "array", items: { type: "string", minLength: 1 }, uniqueItems: true },
  deferredCallbacks: { type: "array", items: { type: "string", minLength: 1 }, uniqueItems: true },
  lazyBodies: { type: "boolean" },
} as const;
