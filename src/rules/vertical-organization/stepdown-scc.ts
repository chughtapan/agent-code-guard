/**
 * @file Uses Tarjan components to forgive recursive cycles and shared helpers
 * while selecting same-band call edges that reverse component-level
 * declaration order.
 */

import type { Edge, Implementation, Violation } from "./stepdown-model.js";

/**
 * Filters same-band call edges that place a caller after a callee outside the
 * caller's strongly connected component. A callee that several functions
 * outside its own cycle call is a shared helper with no single caller to
 * sit below, so its edges are never violations.
 *
 * @param edges Resolved call edges between implementations of one container.
 * @param outsideCallers Functions outside the edges that call each implementation.
 * @returns Violations carrying each offending edge and, when the caller sits in
 * a declaration cycle, the cycle member that actually follows the callee.
 */
export function violatingEdges(
  edges: readonly Edge[],
  outsideCallers: ReadonlyMap<Implementation, ReadonlySet<object>>,
): readonly Violation[] {
  const sameBand = edges.filter((edge) => edge.caller.band === edge.callee.band);
  const componentByMember = componentMembers(stronglyConnectedComponents(sameBand));
  const shared = sharedCallees(edges, outsideCallers);
  return sameBand.flatMap((edge) => shared.has(edge.callee) ? [] : violationFor(edge, componentByMember));
}

/**
 * Builds a test for whether two implementations call each other, directly or
 * through other implementations, in any band.
 *
 * @param edges Resolved call edges between implementations of one container.
 * @returns Predicate that holds when both implementations sit in one call cycle.
 */
export function cycleMembership(
  edges: readonly Edge[],
): (caller: Implementation, callee: Implementation) => boolean {
  const cycleByMember = componentMembers(stronglyConnectedComponents(edges));
  return (caller, callee) => {
    const cycle = cycleByMember.get(caller);
    // Stryker disable next-line ConditionalExpression: Equivalent mutant. Every caller the rule
    // passes here is the caller of one of the edges, so it always belongs to a component.
    return cycle !== undefined && cycle === cycleByMember.get(callee);
  };
}

function sharedCallees(
  edges: readonly Edge[],
  outsideCallers: ReadonlyMap<Implementation, ReadonlySet<object>>,
): ReadonlySet<Implementation> {
  const inOneCycle = cycleMembership(edges);
  const callers = new Map<Implementation, Set<object>>(
    [...outsideCallers].map(([callee, outside]) => [callee, new Set<object>(outside)]),
  );
  for (const edge of edges) {
    if (!inOneCycle(edge.caller, edge.callee)) {
      callers.set(edge.callee, (callers.get(edge.callee) ?? new Set<object>()).add(edge.caller));
    }
  }
  return new Set([...callers].flatMap(([callee, all]) => all.size > 1 ? [callee] : []));
}

function violationFor(
  edge: Edge,
  componentByMember: ReadonlyMap<Implementation, Component>,
): readonly Violation[] {
  const caller = componentByMember.get(edge.caller);
  const callee = componentByMember.get(edge.callee);
  if (caller === undefined || callee === undefined || caller === callee ||
    Math.sign(caller.maxIndex - callee.minIndex) !== 1) {
    return [];
  }
  return [{ edge, cycleBlocker: cycleBlockerFor(caller, edge.caller) }];
}

interface Component {
  readonly members: readonly Implementation[];
  readonly minIndex: number;
  readonly maxIndex: number;
}

function cycleBlockerFor(component: Component, caller: Implementation): Implementation | null {
  const last = (
    // Invariant guarantees a completed component contains at least its root member.
    component.members.at(-1)!
  );
  return last === caller ? null : last;
}

function componentMembers(
  components: readonly Component[],
): ReadonlyMap<Implementation, Component> {
  return new Map(components.flatMap((component) => component.members.map((member) => [member, component] as const)));
}

function currentFrame(frames: readonly TraversalFrame[]): TraversalFrame {
  return (
    // The caller's nonempty-worklist loop guarantees a current frame.
    frames.at(-1)!
  );
}

interface TraversalFrame {
  readonly vertex: Implementation;
  nextNeighbourIndex: number;
}

function stronglyConnectedComponents(edges: readonly Edge[]): readonly Component[] {
  const graph = graphFromEdges(edges);
  const state = new TarjanState(graph.adjacency);
  for (const vertex of graph.vertices) {
    state.visitIfUnseen(vertex);
  }
  return state.components;
}

class TarjanState {
  private readonly adjacency: ReadonlyMap<Implementation, readonly Implementation[]>;
  private readonly indexes = new Map<Implementation, number>();
  private readonly lowlinks = new Map<Implementation, number>();
  private readonly stack: Implementation[] = [];
  private readonly onStack = new Set<Implementation>();
  readonly components: Component[] = [];
  private nextIndex = 0;

  constructor(adjacency: ReadonlyMap<Implementation, readonly Implementation[]>) {
    this.adjacency = adjacency;
  }

  visitIfUnseen(vertex: Implementation): void {
    if (!this.indexes.has(vertex)) {
      this.visitIteratively(vertex);
    }
  }

  private visitIteratively(start: Implementation): void {
    this.enter(start);
    const frames: TraversalFrame[] = [{ vertex: start, nextNeighbourIndex: 0 }];
    while (frames.length > 0) {
      const frame = currentFrame(frames);
      const neighbour = this.nextNeighbour(frame);
      if (neighbour === undefined) {
        this.completeFrame(frame, frames);
      } else {
        this.visitNeighbour(frame.vertex, neighbour, frames);
      }
    }
  }

  private completeFrame(frame: TraversalFrame, frames: TraversalFrame[]): void {
    frames.pop();
    this.completeComponent(frame.vertex);
    const caller = frames.at(-1)?.vertex;
    if (caller !== undefined) {
      this.reduceLowlinkFrom(caller, this.lowlinks, frame.vertex);
    }
  }

  private nextNeighbour(frame: TraversalFrame): Implementation | undefined {
    const neighbours = this.adjacency.get(frame.vertex) ?? [];
    const neighbour = neighbours[frame.nextNeighbourIndex];
    frame.nextNeighbourIndex += 1;
    return neighbour;
  }

  private visitNeighbour(
    vertex: Implementation,
    neighbour: Implementation,
    frames: TraversalFrame[],
  ): void {
    if (!this.indexes.has(neighbour)) {
      this.enter(neighbour);
      frames.push({ vertex: neighbour, nextNeighbourIndex: 0 });
      return;
    }
    if (this.onStack.has(neighbour)) {
      this.reduceLowlinkFrom(vertex, this.indexes, neighbour);
    }
  }

  private enter(vertex: Implementation): void {
    this.indexes.set(vertex, this.nextIndex);
    this.lowlinks.set(vertex, this.nextIndex);
    this.nextIndex += 1;
    this.stack.push(vertex);
    this.onStack.add(vertex);
  }

  private reduceLowlinkFrom(
    vertex: Implementation,
    candidates: ReadonlyMap<Implementation, number>,
    neighbour: Implementation,
  ): void {
    const candidate = candidates.get(neighbour);
    const lowlink = this.lowlinks.get(vertex);
    if (candidate !== undefined && lowlink !== undefined) {
      this.lowlinks.set(vertex, Math.min(lowlink, candidate));
    }
  }

  private completeComponent(vertex: Implementation): void {
    if (this.lowlinks.get(vertex) === this.indexes.get(vertex)) {
      this.components.push(componentFromStack(this.stack, this.onStack, vertex));
    }
  }
}

function graphFromEdges(edges: readonly Edge[]): {
  readonly vertices: ReadonlySet<Implementation>;
  readonly adjacency: ReadonlyMap<Implementation, readonly Implementation[]>;
} {
  const vertices = new Set<Implementation>();
  const adjacency = new Map<Implementation, Implementation[]>();
  for (const edge of edges) {
    vertices.add(edge.caller);
    vertices.add(edge.callee);
    const neighbours = adjacency.get(edge.caller) ?? [];
    neighbours.push(edge.callee);
    adjacency.set(edge.caller, neighbours);
  }
  return { vertices, adjacency };
}

function componentFromStack(
  stack: Implementation[],
  onStack: Set<Implementation>,
  root: Implementation,
): Component {
  const members: Implementation[] = [];
  let member: Implementation | undefined;
  do {
    member = stack.pop();
    if (member === undefined) {
      break;
    }
    onStack.delete(member);
    members.push(member);
  } while (member !== root);
  const ordered = [...members].sort((left, right) => left.index - right.index);
  const last = (
    // Invariant guarantees a completed component contains at least its root member.
    ordered.at(-1)!
  );
  return { members: ordered, minIndex: ordered[0].index, maxIndex: last.index };
}
