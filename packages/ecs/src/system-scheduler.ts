import type { World } from './world.js';

export type SystemPhase = 'pre-update' | 'update' | 'post-update';

export interface WorldSystem {
  readonly id: string;
  readonly phase?: SystemPhase;
  readonly priority?: number;
  readonly before?: readonly string[];
  readonly after?: readonly string[];
  update(world: World, deltaSeconds: number, tick: number): void;
}

interface RegisteredSystem {
  readonly system: WorldSystem;
  readonly order: number;
}

const PHASES: readonly SystemPhase[] = ['pre-update', 'update', 'post-update'];

/** Stable, deterministic system ordering with explicit before/after constraints. */
export class SystemScheduler {
  private readonly systems = new Map<string, RegisteredSystem>();
  private nextOrder = 0;
  private cachedOrder: readonly WorldSystem[] | undefined;

  register(system: WorldSystem): void {
    const id = system.id.trim();
    if (!id) throw new Error('System id cannot be empty.');
    if (id !== system.id)
      throw new Error('System id must not contain leading or trailing whitespace.');
    if (this.systems.has(id)) throw new Error(`System "${id}" is already registered.`);
    if (system.phase !== undefined && !PHASES.includes(system.phase)) {
      throw new Error(`System "${id}" has an unsupported phase.`);
    }
    if (system.priority !== undefined && !Number.isFinite(system.priority)) {
      throw new Error(`System "${id}" priority must be finite.`);
    }
    this.systems.set(id, { system, order: this.nextOrder++ });
    this.cachedOrder = undefined;
  }

  unregister(id: string): boolean {
    const removed = this.systems.delete(id);
    if (removed) this.cachedOrder = undefined;
    return removed;
  }

  run(world: World, deltaSeconds: number, tick: number): void {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0)
      throw new Error('deltaSeconds must be finite and non-negative.');
    if (!Number.isInteger(tick) || tick < 0)
      throw new Error('tick must be a non-negative integer.');
    for (const system of this.getOrderedSystems()) system.update(world, deltaSeconds, tick);
  }

  getOrderedSystemIds(): readonly string[] {
    return this.getOrderedSystems().map((system) => system.id);
  }

  clear(): void {
    this.systems.clear();
    this.cachedOrder = undefined;
  }

  private getOrderedSystems(): readonly WorldSystem[] {
    if (this.cachedOrder) return this.cachedOrder;
    const ordered: WorldSystem[] = [];
    for (const phase of PHASES) ordered.push(...this.sortPhase(phase));
    this.cachedOrder = Object.freeze(ordered);
    return this.cachedOrder;
  }

  private sortPhase(phase: SystemPhase): WorldSystem[] {
    const entries = [...this.systems.values()].filter(
      ({ system }) => (system.phase ?? 'update') === phase,
    );
    const byId = new Map(entries.map((entry) => [entry.system.id, entry]));
    const outgoing = new Map<string, Set<string>>();
    const indegree = new Map<string, number>();
    for (const entry of entries) {
      outgoing.set(entry.system.id, new Set());
      indegree.set(entry.system.id, 0);
    }

    const phaseRank = (system: WorldSystem): number => PHASES.indexOf(system.phase ?? 'update');
    const addSamePhaseEdge = (from: string, to: string, owner: string): void => {
      if (from === to) throw new Error(`System "${owner}" cannot order itself.`);
      const edges = outgoing.get(from)!;
      if (!edges.has(to)) {
        edges.add(to);
        indegree.set(to, indegree.get(to)! + 1);
      }
    };
    const addConstraint = (from: string, to: string, owner: string): void => {
      const fromEntry = this.systems.get(from);
      const toEntry = this.systems.get(to);
      if (!fromEntry || !toEntry) {
        const missing = !fromEntry ? from : to;
        throw new Error(`System "${owner}" references unknown ordering dependency "${missing}".`);
      }
      const fromRank = phaseRank(fromEntry.system);
      const toRank = phaseRank(toEntry.system);
      if (fromRank > toRank) {
        throw new Error(
          `System "${owner}" ordering constraint contradicts phase order (${from} -> ${to}).`,
        );
      }
      if (fromRank < toRank) return; // The phase order already guarantees this dependency.
      addSamePhaseEdge(from, to, owner);
    };

    for (const entry of entries) {
      const { system } = entry;
      for (const target of system.before ?? []) addConstraint(system.id, target, system.id);
      for (const source of system.after ?? []) addConstraint(source, system.id, system.id);
    }

    const compare = (left: RegisteredSystem, right: RegisteredSystem): number =>
      (left.system.priority ?? 0) - (right.system.priority ?? 0) || left.order - right.order;
    const ready = entries.filter(({ system }) => indegree.get(system.id) === 0).sort(compare);
    const result: WorldSystem[] = [];
    while (ready.length > 0) {
      const current = ready.shift()!;
      result.push(current.system);
      for (const nextId of outgoing.get(current.system.id)!) {
        const nextDegree = indegree.get(nextId)! - 1;
        indegree.set(nextId, nextDegree);
        if (nextDegree === 0) {
          ready.push(byId.get(nextId)!);
          ready.sort(compare);
        }
      }
    }
    if (result.length !== entries.length) {
      const cycleIds = entries
        .filter(({ system }) => indegree.get(system.id)! > 0)
        .map(({ system }) => system.id);
      throw new Error(
        `System ordering cycle detected in phase "${phase}": ${cycleIds.join(' -> ')}.`,
      );
    }
    return result;
  }
}
