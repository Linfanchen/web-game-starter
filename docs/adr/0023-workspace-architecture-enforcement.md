# ADR 0023: Workspace-wide architecture enforcement

- Status: Accepted
- Date: 2026-12-09
- Scope: Application layers, workspace dependencies, and architecture tooling

## Context

The original checker inspected hardcoded packages and only the demo domain. Regex import detection missed side-effect imports and re-exports, and new games received no automatic protection. Successful checks did not establish package dependency isolation or absence of cycles.

## Decision

Keep `pnpm check:architecture` as the CLI. Implement the scanner in `tools/architecture/check.ts` using the already installed TypeScript compiler API. Discover direct-child workspace manifests in `apps/*`, `packages/*`, `optional-adapters/*`, and `tools/*`, matching the current pnpm workspace configuration. Scan script sources and root tooling while excluding vendor/build/report directories and symbolic-link traversal. Non-tool workspace directories require manifests, and package names must be unique.

Parse static imports, side-effect imports, re-exports, literal dynamic imports, import-equals/require calls, and import types. Resolve source targets using each project's TypeScript configuration, including aliases and `.js`-to-`.ts` resolution. Diagnostics include repository-relative filename, line, rule, and explanation; violations fail the CLI and CI.

### Enforced policies

- Every app's production `domain/` and `application/` directories are checked, including nested `src/game/` layouts. Local domain imports stay in domain; local application imports stay in domain/application. Place shared pure models in domain and use-case ports in application. Unlayered app helpers cannot bypass these rules.
- Domain cannot import concrete platform packages, engine/network SDKs, Node builtins, or non-domain framework capabilities. Application cannot import concrete browser/runtime/storage adapters or presentation. Both reject common browser/engine identifiers and literal `globalThis` access. Comments, string contents, and ordinary object property names are excluded from identifier checks.
- Cross-package relative source imports are forbidden. Workspace named imports must use declared public exports, including declared subpaths. Exact and wildcard exports respect null exclusions.
- Production source imports require the owning manifest's runtime, optional, or peer dependency declaration. Tests/configuration may use their own development dependencies and root development tooling such as Vitest. Own-project aliases and Node builtins are handled separately.
- Workspace references use the `workspace:` protocol. Missing workspace targets fail. Apps cannot depend on another app, and runtime packages/apps cannot depend on development-tool packages.
- Existing Contracts/Kernel/Runtime Core/Scenes/Testkit/browser-adapter dependency restrictions remain enforced. Optional scale packages remain absent from default demo runtime dependencies.
- Optional SDK runtime imports must be dynamic. Type-only imports are permitted because they are erased; static imports, re-exports, and require calls that load SDKs fail.
- Production workspace declaration/import edges must be acyclic. Runtime source imports/re-exports must be acyclic. Test-only imports and explicit type-only file edges are excluded from runtime cycles.

### Verification

Add filesystem fixture tests under `tools/architecture/`, discovered by Vitest. They build isolated temporary workspaces to exercise both violations and valid cases, including new games, aliases, cycles, exports, and development dependencies. Include architecture tooling and tests in root `pnpm typecheck` via `tools/tsconfig.json`. No new dependency is required.

```bash
pnpm check:architecture
pnpm exec vitest run tools/architecture
pnpm typecheck
```

## Limits and consequences

- This is a static policy checker, not a sandbox or proof of semantic purity. Computed module specifiers, custom bundler aliases not expressed in tsconfig, reflective global access, and arbitrary transitive third-party behavior are not fully analyzed. Browser identifier checks are syntactic; avoid shadowing their reserved names in domain/application code.
- Manifest export checks establish declared visibility; TypeScript and the bundler still validate actual resolution and conditional targets. The checker does not replace typechecking or runtime tests.
- Supported workspace directory groups must be updated alongside `pnpm-workspace.yaml` if new patterns are introduced. Newly added apps within `apps/*` need no checker change.
- Optional SDK installation and adapter typechecking remain separate gaps. Scanning an adapter's imports does not certify its SDK compatibility.
- No framework package APIs or game behavior change in this step. Existing runtime code passes the stricter rules.
