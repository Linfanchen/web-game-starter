# Tick Input Boundary

Use this pipeline for real-time games with fixed simulation ticks. Board/turn-based games can continue to issue semantic commands directly; they do not need a render-frame input queue.

## Capture changes, then assign ticks

Browser adapters write source action states into InputManager. It merges held sources and captures each effective change immediately. `BrowserInputController.advanceFrame()` polls gamepads once and returns an immutable frame containing:

- `down`: sorted final held actions.
- `transitions`: ordered `{ sequence, action, isDown }` entries.
- `isDown`, `wasPressed`, `wasReleased`: queries over that frame's data.

A press/release before sampling produces two transitions: both edge queries are true, final `isDown` is false. For multiple taps in one tick, count/inspect transitions; a boolean query only indicates that at least one matching edge occurred. Multiple sources holding one action produce one aggregate press and a release only after the final source lets go.

Keyboard blur, pointer cancellation/capture loss and gamepad disconnect generate source removals. Gamepad buttons/axes are merged before writing action state so a held stick does not manufacture repeated edges. State-only gamepad polling cannot recover a tap entirely between polls.

## Drive the queue from the existing loop

The composition/presentation layer owns `controller`, the loop, queue and `game` in this example:

```typescript
import { TickInputQueue, toTickInputRecord } from '@wgs/input';
import { FixedStepLoop } from '@wgs/simulation';

const loop = new FixedStepLoop({ stepMs: 1000 / 60 });
const inputs = new TickInputQueue();

function update(deltaMs: number): void {
  const frame = controller.advanceFrame(); // exactly once per render frame
  inputs.enqueue(loop.totalTicks + 1, frame.transitions);

  loop.advance(deltaMs, (fixedSeconds) => {
    // FixedStepLoop increments totalTicks after this callback.
    const tick = inputs.consume(loop.totalTicks + 1);
    game.step(fixedSeconds, tick);
    // If this game selects replay:
    recorder.record(tick.tick, 'input', toTickInputRecord(tick));
  });
}
```

Gem Runner uses this queue in `apps/demo/src/game/scenes/play-scene.ts`; its optional-free runtime does not select ReplayRecorder. The example recorder is game-owned and requires an explicit replay dependency. Consume only inside actual fixed steps. A zero-step frame leaves events queued; a five-step frame consumes them on the assigned tick and carries held state through the other ticks. FixedStepLoop dropped time does not advance tick numbers for work that never ran.

## Ordering and replay

`enqueue(tick, transitions)` accepts future target ticks in non-decreasing order and strictly increasing positive global input sequences. Batches sharing a tick append in sequence order. Redundant transitions, stale/repeated ticks and out-of-order sequences are errors. `consume(tick)` must advance exactly one tick; all returned data and query snapshots are detached and immutable.

`toTickInputRecord()` creates canonical plain `{ tick, down, transitions }` data. `parseTickInputRecord(unknown)` validates and detaches decoded data, rejecting malformed order or contradictory final held state. The game should verify payload tick against its replay command tick and final held state against the queue result. Do not pass query-function snapshots directly into ReplayRecorder.

The queue guarantees grouping-independent results for the **same already tick-stamped transition stream and initial state**. Live next-tick assignment is a latency policy: different event/poll schedules can assign events to different ticks. Raw event order, fixed steps and seeds alone do not guarantee identical real-time mapping across devices. Persist the actual assigned ticks for replay.

Game replay envelopes own schema/game versions, file/action limits, domain state and RNG. Input transition sequence and ReplayCommand sequence are separate ordering fields. The input package has no runtime dependency on replay or simulation; their actual implementations are exercised by development-only integration tests.

## Reset, pause and capacity

`captureState()` returns `{ tick, down, lastSequence }` at the end of the consumed tick, excluding future pending events. Include it in a game snapshot when held input affects future behavior. Restore with `reset(state)` and resupply future input commands from the log; snapshot restoration must not reuse future events from the previous playback.

At a fresh scene/session boundary, reset the simulation and queue together. Gem Runner samples once to synchronize held movement and discards menu/restart edges. InputManager sequences can continue increasing across scene epochs. Pause policy remains app-owned: choose whether to retain paused transitions or resynchronize at an explicit session/replay boundary. Do not silently discard/reassign input and still claim the original replay timeline.

InputManager's between-frame buffer and TickInputQueue's pending buffer default independently to 4096 transitions. Configure `new InputManager({ maxPendingTransitions })`, `BrowserInputController({ input: { maxPendingTransitions } })` and `new TickInputQueue({ maxPendingTransitions })` as needed. Overflow throws before changing accepted input; it does not silently evict old events. Drain regularly, bound paused sessions and stop/resynchronize deliberately after an overflow. Controller shutdown disposes its manager before removing adapters, so pending capacity cannot block listener cleanup. `removeSource()` after terminal disposal returns false; polling and adding input still fail.

## Verification

```bash
pnpm exec vitest run packages/input packages/input-browser
pnpm verify:full
```

Node tests exercise real FixedStepLoop and ReplayRecorder/ReplayPlayer through tick-state reconstruction, grouping variations, dropped time and end-of-tick snapshot restore. Browser adapter tests cover aliases, repeat keys, blur, cancellation and disconnect through injected sources. Existing Edge E2E checks the integrated games; real gamepad hardware and other browser engines still require dedicated acceptance.
