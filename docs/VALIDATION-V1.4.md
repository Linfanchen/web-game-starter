# V1.4.0 Validation record

- Passed: architecture boundary script executed with Node 22 native type stripping.
- Passed: selected core and new package strict TypeScript source/test checks using local path mappings and a Vitest declaration stub; app and optional renderer checks using SDK declaration stubs. These are NOT real SDK compilation or test execution.
- Inconclusive: content package check with incomplete Zod declaration stub (inference unavailable); real Zod typecheck required.
- Not executed: pnpm install, actual Vitest suite, ESLint, production Vite build, browser E2E, real IndexedDB and optional SDK integration tests. pnpm is unavailable and npm dependency installation was not completed. No lockfile has been fabricated.
- Before release: install Node 22 / pnpm 10.12.1, run `pnpm install`, commit the real lockfile, use frozen install in CI, run `pnpm verify:full` after Playwright browser installation. Validate actual SDK adapter types independently.
