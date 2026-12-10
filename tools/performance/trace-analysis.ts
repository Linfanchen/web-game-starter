export interface TraceEvent {
  name: string;
  ph: string;
  ts: number;
  pid: number;
  tid: number;
  dur?: number;
  cat?: string;
  args?: Record<string, unknown>;
}
interface Span {
  name: string;
  start: number;
  end: number;
  category: string;
}

function category(name: string): string {
  if (/GC|GarbageCollect|CollectGarbage/.test(name)) return 'gc';
  if (
    /^(Layout|UpdateLayoutTree|RecalculateStyles|RecalculateStyle|Document::recalcStyle)$/.test(
      name,
    )
  )
    return 'style-layout';
  if (
    /^(Paint|PaintImage|PrePaint|Layerize|UpdateLayer|CompositeLayers|UpdateLayerTree)$/.test(name)
  )
    return 'paint-composite';
  if (
    /FunctionCall|EvaluateScript|RunMicrotasks|FireAnimationFrame|TimerFire|EventDispatch|V8\.Execute|v8\.run/.test(
      name,
    )
  )
    return 'script';
  return 'other';
}

export function analyzeTrace(document: unknown) {
  if (
    !document ||
    typeof document !== 'object' ||
    !Array.isArray((document as { traceEvents?: unknown }).traceEvents)
  )
    throw new Error('Trace must contain a traceEvents array.');
  const events = (document as { traceEvents: unknown[] }).traceEvents.filter(
    (value): value is TraceEvent => {
      if (!value || typeof value !== 'object') return false;
      const event = value as TraceEvent;
      return (
        typeof event.name === 'string' &&
        typeof event.ph === 'string' &&
        Number.isFinite(event.ts) &&
        Number.isInteger(event.pid) &&
        Number.isInteger(event.tid)
      );
    },
  );
  const starts = events.filter((event) => event.name === 'wgs.profile.start');
  const ends = events.filter((event) => event.name === 'wgs.profile.end');
  if (starts.length !== 1 || ends.length !== 1)
    throw new Error('Trace requires exactly one start/end measurement marker.');
  const start = starts[0]!,
    end = ends[0]!;
  if (end.ts <= start.ts || start.pid !== end.pid || start.tid !== end.tid)
    throw new Error('Invalid trace window or renderer thread.');
  const main = events
    .filter((event) => event.pid === start.pid && event.tid === start.tid)
    .sort((a, b) => a.ts - b.ts);
  const spans: Span[] = [];
  const stack: TraceEvent[] = [];
  const add = (name: string, from: number, to: number) => {
    if (Number.isFinite(from) && Number.isFinite(to) && to > from && to > start.ts && from < end.ts)
      spans.push({
        name,
        start: Math.max(from, start.ts),
        end: Math.min(to, end.ts),
        category: category(name),
      });
  };
  let unmatched = 0;
  for (const event of main) {
    if (event.ph === 'X' && event.dur !== undefined)
      add(event.name, event.ts, event.ts + event.dur);
    if (event.ph === 'B') stack.push(event);
    if (event.ph === 'E') {
      const opened = stack.pop();
      if (opened) add(opened.name, opened.ts, event.ts);
      else unmatched++;
    }
  }
  if (!spans.length) throw new Error('Trace contains no renderer main-thread duration events.');
  // Partition the union of nested/overlapping spans: inclusive totals must never be summed as CPU time.
  const points = spans
    .flatMap((span, index) => [
      { ts: span.start, index, begin: true },
      { ts: span.end, index, begin: false },
    ])
    .sort((a, b) => a.ts - b.ts);
  const active = new Set<number>();
  const exclusive = new Map<string, number>();
  const categories = new Map<string, number>();
  let busy = 0,
    overlaps = 0;
  for (let i = 0; i < points.length;) {
    const time = points[i]!.ts;
    while (i < points.length && points[i]!.ts === time) {
      const point = points[i++]!;
      if (point.begin) active.add(point.index);
      else active.delete(point.index);
    }
    const next = points[i]?.ts;
    if (next === undefined || !active.size) continue;
    if (active.size > 256) throw new Error('Trace nesting exceeds analysis limit.');
    const candidates = [...active]
      .map((index) => spans[index]!)
      .sort(
        (a, b) =>
          b.start - a.start ||
          a.end - b.end ||
          Number(b.category !== 'other') - Number(a.category !== 'other'),
      );
    const leaf = candidates[0]!;
    if (candidates.some((span) => span.end < leaf.end)) overlaps++;
    const duration = (next - time) / 1000;
    busy += duration;
    exclusive.set(leaf.name, (exclusive.get(leaf.name) ?? 0) + duration);
    categories.set(leaf.category, (categories.get(leaf.category) ?? 0) + duration);
  }
  const inclusive = new Map<string, { count: number; inclusiveMs: number }>();
  for (const span of spans) {
    const value = inclusive.get(span.name) ?? { count: 0, inclusiveMs: 0 };
    value.count++;
    value.inclusiveMs += (span.end - span.start) / 1000;
    inclusive.set(span.name, value);
  }
  const windowMs = (end.ts - start.ts) / 1000;
  const summary = {
    window: {
      startUs: start.ts,
      endUs: end.ts,
      pid: start.pid,
      tid: start.tid,
      durationMs: windowMs,
    },
    mainThreadBusyMs: busy,
    idleOrUninstrumentedMs: Math.max(0, windowMs - busy),
    categoryExclusiveMs: Object.fromEntries(categories),
    events: [...inclusive]
      .map(([name, value]) => ({ name, ...value, exclusiveMs: exclusive.get(name) ?? 0 }))
      .sort((a, b) => b.exclusiveMs - a.exclusiveMs)
      .slice(0, 30),
    durationEvents: spans.length,
    unmatchedDurationEvents: unmatched + stack.length,
    overlappingSegments: overlaps,
    attribution:
      'Exclusive wall-time partition of traced renderer-main-thread spans; inclusive event totals overlap. Other threads and GPU execution are not included.',
  };
  return summary;
}

export interface ProfileFrame {
  functionName: string;
  url: string;
  lineNumber: number;
  columnNumber: number;
}
export interface CpuProfile {
  startTime: number;
  endTime: number;
  nodes: { id: number; callFrame: ProfileFrame; children?: number[] }[];
  samples?: number[];
  timeDeltas?: number[];
}

export function analyzeCpuProfile(profile: CpuProfile, window: { startUs: number; endUs: number }) {
  if (
    !Array.isArray(profile.nodes) ||
    !profile.samples?.length ||
    profile.samples.length !== profile.timeDeltas?.length ||
    !Number.isFinite(profile.startTime)
  )
    throw new Error('Invalid or empty CPU profile samples.');
  const nodes = new Map(profile.nodes.map((node) => [node.id, node]));
  const parents = new Map<number, number>();
  for (const node of profile.nodes)
    for (const child of node.children ?? []) parents.set(child, node.id);
  const hot = new Map<number, { samples: number; weightMs: number }>();
  let timestamp = profile.startTime;
  let timestampReorders = 0;
  const samples: { timestamp: number; id: number }[] = [];
  for (let index = 0; index < profile.samples.length; index++) {
    const delta = profile.timeDeltas![index]!;
    if (!Number.isFinite(delta)) throw new Error('Invalid CPU sample delta.');
    if (delta < 0) timestampReorders++;
    timestamp += delta;
    if (timestamp < profile.startTime || timestamp > profile.endTime)
      throw new Error('CPU sample timestamp is outside its profile.');
    samples.push({ timestamp, id: profile.samples[index]! });
  }
  // Real Chromium captures can contain locally out-of-order samples. Preserve absolute times,
  // sort them, and report normalization; clamping negative deltas would invent elapsed time.
  samples.sort((a, b) => a.timestamp - b.timestamp);
  timestamp = profile.startTime;
  let total = 0,
    count = 0;
  for (const sample of samples) {
    const from = timestamp;
    timestamp = sample.timestamp;
    const weight =
      Math.max(0, Math.min(timestamp, window.endUs) - Math.max(from, window.startUs)) / 1000;
    if (!weight) continue;
    const id = sample.id;
    if (!nodes.has(id)) throw new Error('CPU sample refers to an unknown call frame.');
    const value = hot.get(id) ?? { samples: 0, weightMs: 0 };
    value.samples++;
    value.weightMs += weight;
    hot.set(id, value);
    total += weight;
    count++;
  }
  if (!count) throw new Error('CPU profile does not overlap the measurement window.');
  const rows = [...hot]
    .map(([id, value]) => {
      const stack: ProfileFrame[] = [];
      const visited = new Set<number>();
      let current: number | undefined = id;
      while (current !== undefined && nodes.has(current)) {
        if (visited.has(current)) throw new Error('Cyclic CPU profile stack.');
        visited.add(current);
        stack.push(nodes.get(current)!.callFrame);
        current = parents.get(current);
      }
      return {
        ...value,
        sharePercent: (100 * value.weightMs) / total,
        frame: nodes.get(id)!.callFrame,
        stack,
      };
    })
    .sort((a, b) => b.weightMs - a.weightMs);
  return {
    samples: count,
    timestampReorders,
    sampleWeightMs: total,
    hotspots: rows.slice(0, 30),
    attribution:
      'Sample-delta-weighted leaf stacks inside the trace window; weights are sampling estimates, not measured per-function CPU durations.',
  };
}
