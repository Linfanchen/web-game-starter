# ADR 0022: Typed command maps and explicit cleanup scopes

- Status: Accepted
- Date: 2026-12-09
- Scope: Kernel APIs and demo composition

## Context

CommandBus previously let registration and execution select unrelated generics for the same string. A caller could claim an incorrect output type. The demo also duplicated cleanup between successful shutdown and failed initialization, allowing ownership lists to drift.

## Decision

Require a command map on each bus. Every key declares its input and output through `CommandDefinition<Input, Output>`. Registration and execution infer their types from the key; callers cannot independently choose an output. Use `NoInfer` on payload and handler positions so a mismatched argument cannot broaden the inferred key. Dynamic, untrusted command data still requires application-level runtime validation.

```ts
interface Commands {
  'score.add': CommandDefinition<{ amount: number }, number>;
}
const commands = new CommandBus<Commands>();
commands.register('score.add', ({ amount }) => amount);
const score = await commands.execute('score.add', { amount: 5 });
```

Add `ResourceScope` to Kernel. Register cleanup callbacks immediately after acquisition with `defer()`. Disposal closes registration synchronously, executes callbacks sequentially in reverse registration order, releases references as it goes, and aggregates failures after attempting every cleanup. Concurrent and repeated callers receive the same promise, including rejection. Callbacks must not await disposal of their own scope.

```ts
const scope = new ResourceScope();
scope.defer(() => input.dispose());
scope.defer(() => runtime.destroy());
await scope.dispose(); // runtime, then input
```

The scope owns callbacks, not resource construction or dependency injection. The demo uses the same scope for startup rollback and normal shutdown. Cleanup ownership transfers from a raw runtime/backend to its lifecycle controller/audio manager only after the wrapper is successfully constructed. Optional audio initialization has a child scope so failure releases partial audio immediately while the game continues silently.

## Consequences

- Existing `new CommandBus()` consumers must define a map and replace per-call input/output generics. All in-repository consumers are migrated.
- TypeScript tests include expected compile errors; Vitest alone cannot verify these, so run package typechecking as well.
- ModuleHost retains its own module startup/stop semantics. ServiceContainer remains a registry without automatic service disposal.
- Scope callbacks explicitly preserve the required resource order; no global registry, automatic finalizer, or browser dependency is introduced.
- This provides cleanup ownership only. Automatic listener scopes, cancellation propagation, plugin discovery, and module-context scope injection remain separate decisions.
