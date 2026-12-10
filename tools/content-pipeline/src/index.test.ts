import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { compileAssetRelease, publishAssetRelease } from './index.js';

let root: string;
let source: string;
let output: string;
const icon = { id: 'icon', type: 'image', source: 'icon.svg' };
const caption = { id: 'caption', type: 'text', source: 'caption.txt' };

function catalog(...assets: unknown[]) {
  return { bundles: [{ id: 'sample', assets }] };
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'wgs-content-'));
  source = join(root, 'source');
  output = join(root, 'published');
  await mkdir(source);
  await writeFile(join(source, icon.source), '<svg/>');
  await writeFile(join(source, caption.source), 'hello');
});

afterEach(async () => {
  if (dirname(root) === resolve(tmpdir())) await rm(root, { recursive: true, force: true });
});

describe('asset releases', () => {
  it('emits deterministic manifests, byte lengths, and SHA-256 names', async () => {
    const first = await compileAssetRelease(
      source,
      catalog({ ...icon, metadata: { z: 1, a: 2 } }, caption),
    );
    const second = await compileAssetRelease(
      source,
      catalog(caption, { ...icon, metadata: { a: 2, z: 1 } }),
    );
    expect(second.id).toBe(first.id);
    expect(second.files).toEqual(first.files);
    expect(first.catalog.bundles[0]!.assets.map((asset) => asset.id)).toEqual(['caption', 'icon']);
    const builtIcon = first.catalog.bundles[0]!.assets[1]!;
    expect(builtIcon.source).toMatch(/^assets\/[a-f0-9]{64}\.svg$/);
    expect(builtIcon.metadata).toMatchObject({ byteLength: 6, z: 1, a: 2 });
    expect(first.files.get(builtIcon.source)?.toString()).toBe('<svg/>');
    await writeFile(join(source, icon.source), '<svg>changed</svg>');
    const changed = await compileAssetRelease(source, catalog(icon, caption));
    expect(changed.id).not.toBe(first.id);
    expect(changed.catalog.bundles[0]!.assets[0]!.source).toBe(
      first.catalog.bundles[0]!.assets[0]!.source,
    );
    expect(changed.catalog.bundles[0]!.assets[1]!.source).not.toBe(builtIcon.source);
  });

  it('rejects missing references, directory references, and paths escaping the source directory', async () => {
    const outside = join(root, 'outside');
    await mkdir(outside);
    await mkdir(join(source, 'directory'));
    await writeFile(join(outside, 'visible.txt'), 'outside');
    await symlink(outside, join(source, 'linked'), 'junction');
    for (const reference of [
      'missing.svg',
      'directory',
      'linked/visible.txt',
      '../outside/visible.txt',
    ]) {
      await expect(
        compileAssetRelease(source, catalog({ ...icon, source: reference })),
      ).rejects.toThrow(/unable to compile asset.*sample\/icon/i);
    }
    await expect(compileAssetRelease(source, catalog(icon, icon))).rejects.toThrow(/duplicate/i);
  });

  it('keeps the previous release readable when installing a replacement fails', async () => {
    const first = await publishAssetRelease(source, catalog(icon), output);
    const pointerPath = join(output, 'current.json');
    const originalPointer = await readFile(pointerPath, 'utf8');
    const originalCatalog = await readFile(join(output, first.catalog), 'utf8');
    await writeFile(join(source, icon.source), '<svg>new</svg>');
    const next = await compileAssetRelease(source, catalog(icon));
    // A non-empty conflicting release directory forces the directory install to fail.
    const conflict = join(output, 'releases', next.id);
    await mkdir(conflict);
    await writeFile(join(conflict, 'catalog.json'), '{}');

    await expect(publishAssetRelease(source, catalog(icon), output)).rejects.toThrow(
      /install asset release/i,
    );
    expect(await readFile(pointerPath, 'utf8')).toBe(originalPointer);
    expect(await readFile(join(output, first.catalog), 'utf8')).toBe(originalCatalog);
    const firstFile = JSON.parse(originalCatalog).bundles[0].assets[0].source;
    expect(await readFile(join(output, 'releases', first.id, firstFile), 'utf8')).toBe('<svg/>');
  });

  it('publishes identical releases idempotently and retains older successful releases', async () => {
    const [first, concurrent] = await Promise.all([
      publishAssetRelease(source, catalog(icon), output),
      publishAssetRelease(source, catalog(icon), output),
    ]);
    expect(concurrent).toEqual(first);
    await writeFile(join(source, icon.source), '<svg>new</svg>');
    const next = await publishAssetRelease(source, catalog(icon), output);
    expect(next.id).not.toBe(first.id);
    expect(JSON.parse(await readFile(join(output, 'current.json'), 'utf8'))).toEqual(next);
    expect(await readFile(join(output, first.catalog))).toBeDefined();
  });
});
