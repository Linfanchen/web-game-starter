# ADR 0026: Preserve saves from newer schemas

- Status: Accepted
- Date: 2026-12-09

## Context

LocalSaveStore returned null when an older client read a newer schema, then allowed that client to overwrite the same key with a lower schema. Revision-based pending recovery could also delete or replace a newer-schema copy when its revision was lower than the other copy. A null load result could not distinguish this situation from a missing save.

## Decision

Export `SaveSchemaVersionError` from Contracts with code `SAVE_SCHEMA_NEWER` and key/storedVersion/requestedVersion fields. LocalSaveStore checks both structurally valid primary and pending envelopes before any load repair, pending cleanup, or write. If either schema exceeds the requested version, throw this error without changing either raw record, regardless of revision. Do not invoke migration for this case.

This intentionally changes newer-schema `load()` from returning null to throwing a typed error. Existing missing/malformed handling, legacy envelopes, forward migration and same-schema writes remain supported. Callers must catch this error and preserve the save; they may offer an explicitly unsaved session. Explicit `remove()` retains its deletion semantics and is not invoked automatically.

Mosaic catches the contract error through its injected SaveStorePort, presents a persistent newer-version warning, and blocks persistence for the rest of the session, including after restart. If a newer save appears after initialization, the write guard provides the same protection. Normal gameplay remains available in memory.

## Verification and limits

Tests cover newer primary/pending copies, both revision orderings, missing peers, exact raw-record preservation with no writes/removals, continued same-schema writes and upgrades, and Puzzle encountering the newer version before or after startup. Browser coverage verifies unsaved play/restart preserves the newer record and its warning remains visible.

This protects the versions observed during synchronous read/check/write; localStorage is not a multi-tab transaction. IndexedDB's independent async store already rejects schema downgrade transactionally. No multi-tab locking or cloud conflict protocol is added.
