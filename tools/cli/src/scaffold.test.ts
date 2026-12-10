import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import { templates } from './catalog.js';
import { copyable, createApp, parseCreateArguments } from './scaffold.js';

const execute = promisify(execFile);
const repository = fileURLToPath(new URL('../../../', import.meta.url));
const temporary: string[] = [];
async function workspace() {
  const root = await mkdtemp(join(tmpdir(), 'wgs-cli-'));
  temporary.push(root);
  return root;
}
async function put(root: string, path: string, value: string) {
  const target = join(root, path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, value);
}
afterEach(async () => {
  for (const root of temporary.splice(0)) {
    if (dirname(resolve(root)) !== resolve(tmpdir()) || !basename(root).startsWith('wgs-cli-'))
      throw new Error('Refusing cleanup outside test temporary directories.');
    await rm(root, { recursive: true, force: true });
  }
});

describe('game scaffolding', () => {
  it('isolates identity and ports while excluding dependencies, output and local secrets', async () => {
    const root = await workspace();
    await put(root, 'apps/puzzle/package.json', '{"name":"@games/puzzle"}');
    await put(root, 'apps/puzzle/vite.config.ts', 'export default {server: {port: 5173}};');
    await put(
      root,
      'apps/puzzle/src/main.ts',
      "'Mosaic'; 'MOSAIC'; 'wgs.mosaic.save'; 'mosaic-1';",
    );
    await put(root, 'apps/puzzle/src/model.test.ts', '// retained behavior tests');
    for (const path of [
      'node_modules/sdk/index.js',
      'dist/index.html',
      '.env',
      '.env.local',
      'debug.log',
    ])
      await put(root, `apps/puzzle/${path}`, 'private');
    await put(root, 'apps/puzzle/.env.example', 'PUBLIC_EXAMPLE=1');
    const first = await createApp(root, 'new-rules', { template: 'rules', title: '新游戏' });
    expect(first.port).toBe(5174);
    expect(JSON.parse(await readFile(join(first.directory, 'package.json'), 'utf8')).name).toBe(
      '@games/new-rules',
    );
    expect(await readFile(join(first.directory, 'src/main.ts'), 'utf8')).toBe(
      "'新游戏'; '新游戏'; 'wgs.games.new-rules.save'; 'new-rules-1';",
    );
    expect(await readdir(first.directory)).toEqual(
      expect.arrayContaining(['.env.example', 'src', 'README.md']),
    );
    expect(await readdir(first.directory)).not.toEqual(expect.arrayContaining(['.env']));
    for (const path of ['node_modules', 'dist', '.env.local', 'debug.log'])
      await expect(readFile(join(first.directory, path))).rejects.toThrow();
    expect(await readFile(join(first.directory, 'src/model.test.ts'), 'utf8')).toContain(
      'retained',
    );
    expect((await createApp(root, 'other-rules', { profile: 'dom-local' })).port).toBe(5175);
  });

  it('preserves an existing destination and rolls back only a newly reserved destination', async () => {
    const root = await workspace();
    await put(root, 'apps/existing/sentinel', 'keep');
    await expect(createApp(root, 'existing')).rejects.toThrow('already exists');
    expect(await readFile(join(root, 'apps/existing/sentinel'), 'utf8')).toBe('keep');
    await expect(createApp(root, 'missing-source')).rejects.toThrow();
    expect(await readdir(join(root, 'apps'))).toEqual(['existing']);
  });

  it.each(['../escape', 'My Game', 'con', 'a--b', ''])(
    'rejects unsafe app name %s',
    async (name) => {
      await expect(createApp(await workspace(), name)).rejects.toThrow('kebab-case');
    },
  );

  it.each([
    { options: { template: 'unknown' }, message: 'Unknown template' },
    { options: { profile: 'unknown' }, message: 'Unknown runtime profile' },
    { options: { template: 'rules', profile: '2d-phaser-local' }, message: 'incompatible' },
    { options: { profile: '2d-pixi-local' }, message: 'not scaffoldable' },
    { options: { title: '<script>' }, message: 'Title must contain' },
    { options: { title: "quote'" }, message: 'Title must contain' },
    { options: { port: '0' }, message: 'Port 0 is invalid' },
    { options: { port: '65536' }, message: 'Port 65536 is invalid' },
    { options: { port: '1.5' }, message: 'Port must be an integer' },
  ])('rejects invalid options $options before copying', async ({ options, message }) => {
    const root = await workspace();
    await expect(createApp(root, 'safe-name', options)).rejects.toThrow(message);
    await expect(readFile(join(root, 'apps/safe-name/package.json'))).rejects.toThrow();
  });

  it('rejects a port configured by an existing app', async () => {
    const root = await workspace();
    await put(root, 'apps/another/vite.config.ts', 'export default {server:{port:5180}};');
    await expect(createApp(root, 'new-game', { port: '5180' })).rejects.toThrow(
      'already configured',
    );
  });

  it('parses explicit options and rejects ambiguous or unknown arguments', () => {
    expect(
      parseCreateArguments(['game', '--template', 'rules', '--title', 'My Game', '--port', '5180']),
    ).toEqual({ name: 'game', options: { template: 'rules', title: 'My Game', port: '5180' } });
    for (const args of [
      ['game', '--template'],
      ['game', '--port', '--title'],
      ['game', '--oops', 'x'],
      ['game', '--port', '5180', '--port', '5181'],
    ])
      expect(() => parseCreateArguments(args)).toThrow();
  });

  it.each(templates)(
    'generates a type-safe, buildable $id app with valid boundaries',
    async (template) => {
      const root = await workspace();
      await cp(join(repository, 'apps', template.source), join(root, 'apps', template.source), {
        recursive: true,
        filter: copyable,
      });
      for (const file of ['package.json', 'tsconfig.base.json'])
        await cp(join(repository, file), join(root, file));
      // Supply workspace manifests to the real checker before attaching installed dependencies.
      for (const group of ['packages', 'optional-adapters'])
        for (const entry of await readdir(join(repository, group), { withFileTypes: true })) {
          if (!entry.isDirectory()) continue;
          await put(
            root,
            `${group}/${entry.name}/package.json`,
            await readFile(join(repository, group, entry.name, 'package.json'), 'utf8'),
          );
        }
      await put(
        root,
        'tools/content-pipeline/package.json',
        await readFile(join(repository, 'tools/content-pipeline/package.json'), 'utf8'),
      );
      const generated = await createApp(root, `test-${template.id}`, {
        template: template.id,
        port: '5188',
      });
      if (template.id === 'phaser') {
        const entry = await readFile(join(generated.directory, 'index.html'), 'utf8');
        expect(entry).toContain('/src/main.ts');
        expect(entry).not.toContain('/src/hub.ts');
        await expect(readFile(join(generated.directory, 'src/hub.ts'))).rejects.toThrow();
        expect(await readFile(join(generated.directory, 'vite.config.ts'), 'utf8')).not.toContain(
          'gem-runner.html',
        );
      }
      const checker = pathToFileURL(join(repository, 'tools/architecture/check.ts')).href;
      await execute(
        process.execPath,
        [
          join(repository, 'node_modules/tsx/dist/cli.mjs'),
          '--input-type=module',
          '-e',
          `import {checkArchitecture} from ${JSON.stringify(checker)}; const errors = await checkArchitecture(${JSON.stringify(root)}); if(errors.length) throw new Error(JSON.stringify(errors));`,
        ],
        { cwd: repository },
      );
      await symlink(join(repository, 'node_modules'), join(root, 'node_modules'), 'junction');
      await symlink(
        join(repository, 'apps', template.source, 'node_modules'),
        join(generated.directory, 'node_modules'),
        'junction',
      );
      await execute(
        process.execPath,
        [
          join(repository, 'node_modules/typescript/bin/tsc'),
          '--noEmit',
          '-p',
          join(generated.directory, 'tsconfig.json'),
        ],
        { cwd: repository },
      );
      await execute(
        process.execPath,
        [join(repository, 'node_modules/vite/bin/vite.js'), 'build', generated.directory],
        { cwd: repository },
      );
      expect(await readFile(join(generated.directory, 'dist/index.html'), 'utf8')).toContain(
        generated.title,
      );
      // Run retained reference tests against the generated source rather than only the originals.
      await put(
        root,
        'vitest.config.mjs',
        "export default {test:{include:['src/**/*.test.ts'],environment:'node'}};",
      );
      await execute(
        process.execPath,
        [
          join(repository, 'node_modules/vitest/vitest.mjs'),
          'run',
          '--root',
          generated.directory,
          '--config',
          join(root, 'vitest.config.mjs'),
        ],
        { cwd: repository },
      );
    },
    60000,
  );
});
