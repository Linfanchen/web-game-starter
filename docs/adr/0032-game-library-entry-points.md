# ADR 0032: Game Library and Independent Game Entries

- Status: Accepted
- Date: 2026-12-09

## Context

The root development URL opened Gem Runner directly, making the two other reference games difficult to discover. A card library needs to expose all three without creating their runtimes on the homepage or copying game rules into navigation code.

## Decision

Use two Vite HTML entries in `apps/demo`: `index.html` for the Playroom library and `gem-runner.html` for the existing game. Library-owned DOM code handles category/search state and links; `src/main.ts` remains the Gem Runner composition entry. Navigation unloads the previous page, preserving existing game lifetime ownership. No UI framework or package dependency is introduced.

Root `dev` starts all three apps. Development links preserve the hostname and target Puzzle/Tower ports 5174/5175. Environment overrides `VITE_PUZZLE_URL` and `VITE_TOWER_DEFENSE_URL` allow custom destinations; E2E supplies its own ports. Production defaults are relative `./puzzle/` and `./tower-defense/`. Hosting must mount the independent outputs there or configure overrides; builds do not provide a hosting service. Puzzle/Tower use relative asset bases for subdirectory deployment.

Keep the Phaser template focused on a single game: promote its game HTML to `index.html`, remove library-only files and remove the extra build entry. Preserve the source-game tests and save isolation. Existing template fixtures without a library continue to work.

## Consequences and verification

The library has no game runtime, canvas or audio side effects. It uses native links, pressed-state filter buttons, a labeled search box and live result counts. E2E covers filtering/search/reset, mobile overflow, keyboard operation and all three game destinations, while the original smoke scenario targets `gem-runner.html`. Screenshots capture desktop and mobile layouts. CLI integration checks that generated Phaser apps open the game directly and still typecheck/build/test.

Game rules, saves, replay formats and shared package APIs remain app-owned or unchanged. Root preview serves only the library/Gem Runner build; production hosting of other apps requires explicit assembly. Browser checks use Edge locally and do not establish default Chromium, other browser or physical device acceptance.
