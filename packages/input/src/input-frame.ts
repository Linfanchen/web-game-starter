import type { InputFrameSnapshot, InputTransition, TickInputRecord } from '@wgs/contracts';

export function assertTick(tick: number, minimum = 1): void {
  if (!Number.isSafeInteger(tick) || tick < minimum)
    throw new Error(`Input tick must be a safe integer >= ${minimum}.`);
}

export function copyDown(value: unknown): readonly string[] {
  if (
    !Array.isArray(value) ||
    value.some((action: unknown) => typeof action !== 'string' || !action.trim())
  )
    throw new Error('Input down must be an array of non-empty action names.');
  const actions = value as string[];
  if (new Set(actions).size !== actions.length) throw new Error('Duplicate held input action.');
  return Object.freeze([...actions].sort());
}

export function copyTransitions(value: unknown, afterSequence = 0): readonly InputTransition[] {
  if (!Array.isArray(value)) throw new Error('Input transitions must be an array.');
  let sequence = afterSequence;
  return Object.freeze(
    value.map((item: unknown) => {
      if (!item || typeof item !== 'object') throw new Error('Invalid input transition.');
      const edge = item as Record<string, unknown>;
      if (
        typeof edge.sequence !== 'number' ||
        !Number.isSafeInteger(edge.sequence) ||
        edge.sequence <= sequence
      )
        throw new Error('Input transition sequence must be positive and strictly increasing.');
      if (
        typeof edge.action !== 'string' ||
        !edge.action.trim() ||
        typeof edge.isDown !== 'boolean'
      )
        throw new Error('Invalid input transition action or state.');
      sequence = edge.sequence;
      return Object.freeze({ sequence, action: edge.action, isDown: edge.isDown });
    }),
  );
}

/** Internal immutable snapshot construction; transitions have already been copied/frozen. */
export function createInputFrame(
  down: Iterable<string>,
  transitions: readonly InputTransition[],
): InputFrameSnapshot {
  const held = new Set(down);
  const pressed = new Set(transitions.filter((edge) => edge.isDown).map((edge) => edge.action));
  const released = new Set(transitions.filter((edge) => !edge.isDown).map((edge) => edge.action));
  return Object.freeze({
    down: Object.freeze([...held].sort()),
    transitions: Object.freeze([...transitions]),
    isDown: (action: string) => held.has(action),
    wasPressed: (action: string) => pressed.has(action),
    wasReleased: (action: string) => released.has(action),
  });
}

/** Validate and detach JSON data before assigning it to a replay tick. File size/version limits are game-owned. */
export function parseTickInputRecord(value: unknown): TickInputRecord {
  if (!value || typeof value !== 'object') throw new Error('Invalid tick input record.');
  const record = value as Record<string, unknown>;
  if (typeof record.tick !== 'number') throw new Error('Invalid input tick.');
  assertTick(record.tick);
  const down = copyDown(record.down);
  const transitions = copyTransitions(record.transitions);
  const last = new Map<string, boolean>();
  for (const edge of transitions) {
    if (last.get(edge.action) === edge.isDown)
      throw new Error('Repeated input transition without a state change.');
    last.set(edge.action, edge.isDown);
  }
  for (const [action, isDown] of last)
    if (down.includes(action) !== isDown)
      throw new Error('Input record held state disagrees with its transitions.');
  return Object.freeze({ tick: record.tick, down, transitions });
}

/** Strip query functions and retain only canonical, detached JSON-compatible data. */
export function toTickInputRecord(frame: TickInputRecord): TickInputRecord {
  return parseTickInputRecord(frame);
}
