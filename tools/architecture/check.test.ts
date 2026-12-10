import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkArchitecture } from './check.js';

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'wgs-architecture-'));
  await fixture({
    'package.json': JSON.stringify({
      name: 'fixture',
      devDependencies: { vitest: '*', typescript: '*' },
    }),
  });
});
afterEach(async () => {
  // Only remove the exact test directory allocated under the system temp directory.
  if (
    dirname(resolve(root)) !== resolve(tmpdir()) ||
    !root.split(/[\\/]/).at(-1)?.startsWith('wgs-architecture-')
  )
    throw new Error('Invalid fixture cleanup path.');
  await rm(root, { recursive: true, force: true });
});
async function fixture(files: Record<string, string>): Promise<void> {
  for (const [name, source] of Object.entries(files)) {
    const path = join(root, name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, source, 'utf8');
  }
}
function manifest(
  name: string,
  dependencies: Record<string, string> = {},
  rest: Record<string, unknown> = {},
): string {
  return JSON.stringify({ name, dependencies, exports: { '.': './src/index.ts' }, ...rest });
}
async function rules(): Promise<string[]> {
  return (await checkArchitecture(root)).map((item) => item.rule);
}

describe('workspace architecture policies', () => {
  it.each(['src/domain/model.ts', 'src/game/domain/model.ts', 'src/application/use-case.ts'])(
    'discovers new apps and rejects browser APIs in %s',
    async (file) => {
      await fixture({
        'apps/new-game/package.json': manifest('@games/new-game'),
        [`apps/new-game/${file}`]: 'export const bad = window.localStorage;',
      });
      const findings = await checkArchitecture(root);
      expect(findings).toContainEqual(
        expect.objectContaining({ file: `apps/new-game/${file}`, line: 1, rule: 'browser-api' }),
      );
    },
  );

  it('ignores comments, strings and property names when checking browser identifiers', async () => {
    await fixture({
      'apps/puzzle/package.json': manifest('@games/puzzle'),
      'apps/puzzle/src/domain/model.ts':
        '// window.document\nexport const text = "localStorage"; export const state = { window: 1 }; export const value = state.window;',
    });
    expect(await checkArchitecture(root)).toEqual([]);
  });

  it.each(['globalThis.document', "globalThis['localStorage']"])(
    'rejects indirect browser globals: %s',
    async (source) => {
      await fixture({
        'apps/a/package.json': manifest('@games/a'),
        'apps/a/src/domain/model.ts': `export const value = ${source};`,
      });
      expect(await rules()).toContain('browser-api');
    },
  );

  it.each([
    "import '../presentation/view.js';",
    "export { view } from '../presentation/view.js';",
    "void import('../presentation/view.js');",
    "require('../presentation/view.js');",
  ])('checks all import forms for layer violations: %s', async (source) => {
    await fixture({
      'apps/a/package.json': manifest('@games/a'),
      'apps/a/src/domain/model.ts': source,
      'apps/a/src/presentation/view.ts': 'export const view = 1;',
    });
    expect(await rules()).toContain('app-layer');
  });

  it('prevents application from importing presentation or concrete persistence', async () => {
    await fixture({
      'apps/a/package.json': manifest('@games/a', { '@wgs/persistence': 'workspace:*' }),
      'packages/persistence/package.json': manifest('@wgs/persistence'),
      'apps/a/src/application/use-case.ts':
        "import '../scenes/view.js'; import type { Store } from '@wgs/persistence';",
      'apps/a/src/scenes/view.ts': 'export {};',
    });
    expect((await rules()).filter((rule) => rule === 'app-layer')).toHaveLength(2);
  });

  it('resolves tsconfig aliases before checking app layers', async () => {
    await fixture({
      'apps/a/package.json': manifest('@games/a'),
      'apps/a/tsconfig.json': JSON.stringify({
        compilerOptions: {
          baseUrl: '.',
          paths: { '~/*': ['src/*'] },
          moduleResolution: 'bundler',
          module: 'esnext',
        },
      }),
      'apps/a/src/application/use-case.ts': "import '~/presentation/view.js';",
      'apps/a/src/presentation/view.ts': 'export {};',
    });
    expect(await rules()).toContain('app-layer');
    expect(await rules()).not.toContain('undeclared-dependency');
  });

  it('allows pure domain dependencies and application ports for a new game', async () => {
    await fixture({
      'packages/contracts/package.json': manifest('@wgs/contracts'),
      'packages/contracts/src/index.ts': 'export interface Save {}',
      'packages/simulation/package.json': manifest('@wgs/simulation'),
      'packages/simulation/src/index.ts': 'export const seed = 1;',
      'apps/b/package.json': manifest('@games/b', {
        '@wgs/contracts': 'workspace:*',
        '@wgs/simulation': 'workspace:*',
      }),
      'apps/b/src/domain/model.ts':
        "import { seed } from '@wgs/simulation'; export const model = seed;",
      'apps/b/src/application/game.ts':
        "import type { Save } from '@wgs/contracts'; import { model } from '../domain/model.js';",
    });
    expect(await checkArchitecture(root)).toEqual([]);
  });

  it('rejects relative cross-package paths and private subpaths', async () => {
    await fixture({
      'packages/a/package.json': manifest('@wgs/a', { '@wgs/b': 'workspace:*' }),
      'packages/b/package.json': manifest('@wgs/b'),
      'packages/b/src/private.ts': 'export const hidden = 1;',
      'packages/a/src/index.ts':
        "import '../../b/src/private.js'; export { hidden } from '@wgs/b/src/private';",
    });
    expect(await rules()).toEqual(expect.arrayContaining(['cross-package-path', 'public-exports']));
  });

  it('allows an explicitly exported workspace subpath', async () => {
    await fixture({
      'packages/a/package.json': manifest('@wgs/a', { '@wgs/b': 'workspace:*' }),
      'packages/b/package.json': manifest(
        '@wgs/b',
        {},
        { exports: { './feature': './src/feature.ts' } },
      ),
      'packages/a/src/index.ts': "import '@wgs/b/feature';",
      'packages/b/src/feature.ts': 'export {};',
    });
    expect(await checkArchitecture(root)).toEqual([]);
  });

  it('rejects undeclared external/workspace dependencies and runtime use of dev dependencies', async () => {
    await fixture({
      'packages/a/package.json': manifest('@wgs/a', {}, { devDependencies: { vitest: '*' } }),
      'packages/b/package.json': manifest('@wgs/b'),
      'packages/a/src/index.ts': "import 'zod'; import '@wgs/b'; import 'vitest';",
    });
    expect((await rules()).filter((rule) => rule === 'undeclared-dependency')).toHaveLength(3);
  });

  it('allows root test tooling and explicit testkit dev dependencies without creating runtime cycles', async () => {
    await fixture({
      'packages/a/package.json': manifest(
        '@wgs/a',
        {},
        { devDependencies: { '@wgs/b': 'workspace:*' } },
      ),
      'packages/b/package.json': manifest('@wgs/b', { '@wgs/a': 'workspace:*' }),
      'packages/a/src/index.test.ts': "import { it } from 'vitest'; import '@wgs/b';",
      'packages/a/src/index.ts': 'export {};',
    });
    expect(await checkArchitecture(root)).toEqual([]);
  });

  it.each([
    "import { Renderer } from 'three';",
    "export * from 'three';",
    "import 'three';",
    "const sdk = require('three');",
  ])('requires lazy runtime SDK loading: %s', async (source) => {
    await fixture({
      'optional-adapters/three/package.json': manifest(
        '@wgs/runtime-three',
        {},
        { peerDependencies: { three: '*' } },
      ),
      'optional-adapters/three/src/index.ts': source,
    });
    expect(await rules()).toContain('lazy-sdk');
  });

  it('allows dynamic SDK loading, type-only imports, and import types', async () => {
    await fixture({
      'optional-adapters/three/package.json': manifest(
        '@wgs/runtime-three',
        {},
        { peerDependencies: { three: '*' } },
      ),
      'optional-adapters/three/src/index.ts':
        "import type { Scene } from 'three'; export type { Camera } from 'three'; import { type Vector3 } from 'three'; type T = import('three').Scene; export const load = () => import('three');",
    });
    expect(await checkArchitecture(root)).toEqual([]);
  });

  it('detects production package cycles even when declared edges are unused', async () => {
    await fixture({
      'packages/a/package.json': manifest('@wgs/a', { '@wgs/b': 'workspace:*' }),
      'packages/b/package.json': manifest('@wgs/b', { '@wgs/a': 'workspace:*' }),
    });
    expect(await rules()).toContain('package-cycle');
  });

  it('detects runtime file cycles but ignores erased type-only cycles', async () => {
    await fixture({
      'packages/a/package.json': manifest('@wgs/a'),
      'packages/a/src/a.ts': "export * from './b.js';",
      'packages/a/src/b.ts': "void import('./a.js');",
    });
    expect(await rules()).toContain('source-cycle');
    await fixture({
      'packages/a/src/a.ts': "import type { B } from './b.js'; export type A = string;",
      'packages/a/src/b.ts': "import type { A } from './a.js'; export type B = string;",
    });
    expect(await checkArchitecture(root)).toEqual([]);
  });

  it('keeps optional demo isolation without restricting other games', async () => {
    await fixture({
      'packages/ecs/package.json': manifest('@wgs/ecs'),
      'apps/demo/package.json': manifest('@wgs/demo', { '@wgs/ecs': 'workspace:*' }),
      'apps/td/package.json': manifest('@games/td', { '@wgs/ecs': 'workspace:*' }),
    });
    const findings = await checkArchitecture(root);
    expect(findings.filter((item) => item.rule === 'demo-optional')).toEqual([
      expect.objectContaining({ file: 'apps/demo/package.json' }),
    ]);
  });

  it('checks core boundaries and detects missing package manifests', async () => {
    await fixture({
      'packages/contracts/package.json': manifest('@wgs/contracts', { zod: '*' }),
      'packages/contracts/src/index.ts': "import 'zod';",
      'packages/kernel/package.json': manifest('@wgs/kernel', { phaser: '*' }),
      'packages/kernel/src/index.ts': "import 'phaser';",
      'apps/missing/src/domain/model.ts': 'export {};',
    });
    expect(await rules()).toEqual(expect.arrayContaining(['package-boundary', 'manifest']));
    expect((await rules()).filter((rule) => rule === 'package-boundary')).toHaveLength(2);
  });

  it('ignores generated/vendor folders and permits static asset imports', async () => {
    await fixture({
      'apps/a/package.json': manifest('@games/a'),
      'apps/a/src/main.ts': "import './style.css'; import icon from './icon.png';",
      'apps/a/dist/invalid.js': "import 'missing';",
      'apps/a/node_modules/vendor/index.js': "import 'missing';",
    });
    expect(await checkArchitecture(root)).toEqual([]);
  });
  it('does not let unlayered helpers bypass application boundaries', async () => {
    await fixture({
      'apps/a/package.json': manifest('@games/a'),
      'apps/a/src/application/game.ts': "import '../adapter.js';",
      'apps/a/src/adapter.ts': 'export {};',
    });
    expect(await rules()).toContain('app-layer');
  });

  it('keeps nested domain folders under the domain policy', async () => {
    await fixture({
      'apps/a/package.json': manifest('@games/a'),
      'apps/a/src/app/domain/game.ts': 'window.localStorage;',
    });
    expect(await rules()).toContain('browser-api');
  });

  it('respects null exclusions in wildcard package exports', async () => {
    await fixture({
      'packages/a/package.json': manifest('@wgs/a', { '@wgs/b': 'workspace:*' }),
      'packages/b/package.json': manifest(
        '@wgs/b',
        {},
        { exports: { './*': './src/*.ts', './private/*': null } },
      ),
      'packages/a/src/index.ts': "import '@wgs/b/private/secret';",
    });
    expect(await rules()).toContain('public-exports');
  });

  it('keeps reusable packages and other apps independent of game applications', async () => {
    await fixture({
      'apps/a/package.json': manifest('@games/a'),
      'apps/b/package.json': manifest('@games/b', { '@games/a': 'workspace:*' }),
      'packages/library/package.json': manifest('@wgs/library', { '@games/a': 'workspace:*' }),
    });
    expect((await rules()).filter((rule) => rule === 'workspace-direction')).toHaveLength(2);
  });

  it('reports missing local source imports and invalid workspace declarations', async () => {
    await fixture({
      'packages/a/package.json': manifest('@wgs/a', {
        '@wgs/missing': 'workspace:*',
        '@wgs/b': '*',
      }),
      'packages/b/package.json': manifest('@wgs/b'),
      'packages/a/src/index.ts': "import './missing.js';",
    });
    expect(await rules()).toEqual(
      expect.arrayContaining(['unresolved-local', 'workspace-dependency']),
    );
  });
  it('prevents simulation from depending on concrete runtime packages', async () => {
    await fixture({
      'packages/simulation/package.json': manifest('@wgs/simulation', {
        '@wgs/runtime-phaser': 'workspace:*',
      }),
      'packages/runtime-phaser/package.json': manifest('@wgs/runtime-phaser'),
      'packages/simulation/src/index.ts': "import '@wgs/runtime-phaser';",
    });
    expect(await rules()).toContain('package-boundary');
  });
});
