import { createHash } from 'node:crypto';
import {
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { parseAssetCatalog, type AssetCatalog } from '@wgs/content';

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const sha256 = (bytes: string | Buffer): string => createHash('sha256').update(bytes).digest('hex');

export interface AssetRelease {
  readonly id: string;
  readonly catalog: AssetCatalog;
  /** Paths relative to the immutable release directory. */
  readonly files: ReadonlyMap<string, Buffer>;
}

function sortedJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortedJson);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .sort(([a], [b]) => compare(a, b))
      .map(([key, child]) => [key, sortedJson(child)]),
  );
}

function sourceSegments(source: string): string[] {
  const segments = source.split('/');
  if (segments.some((part) => !/^[a-z\d_.-]+$/i.test(part) || part === '.' || part === '..'))
    throw new Error(`Expected a relative asset path, received "${source}".`);
  return segments;
}

/** Compiles an existing content catalog into a deterministic release without writing files. */
export async function compileAssetRelease(
  sourceDirectory: string,
  input: unknown,
): Promise<AssetRelease> {
  const catalog = parseAssetCatalog(input);
  if (catalog.schemaVersion !== 1) throw new Error('Unsupported source asset catalog version.');
  const root = await realpath(sourceDirectory);
  const files = new Map<string, Buffer>();
  const sources = new Map<string, { source: string; sha256: string; byteLength: number }>();

  async function readAsset(source: string) {
    const existing = sources.get(source);
    if (existing) return existing;
    const path = await realpath(join(root, ...sourceSegments(source)));
    const rel = relative(root, path);
    if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel))
      throw new Error(`Asset "${source}" resolves outside the source directory.`);
    if (!(await stat(path)).isFile()) throw new Error(`Asset "${source}" must be a file.`);
    const bytes = await readFile(path);
    const hash = sha256(bytes);
    const extension = extname(source).toLowerCase();
    const released = {
      source: `assets/${hash}${extension}`,
      sha256: hash,
      byteLength: bytes.length,
    };
    files.set(released.source, bytes);
    sources.set(source, released);
    return released;
  }

  const bundles: AssetCatalog['bundles'] = [];
  for (const bundle of [...catalog.bundles].sort((a, b) => compare(a.id, b.id))) {
    const assets: typeof bundle.assets = [];
    for (const asset of [...bundle.assets].sort((a, b) => compare(a.id, b.id))) {
      if (asset.type === 'atlas')
        throw new Error(`Asset "${asset.id}" requires a multi-file atlas pipeline.`);
      let released: Awaited<ReturnType<typeof readAsset>>;
      try {
        released = await readAsset(asset.source);
      } catch (error) {
        throw new Error(`Unable to compile asset "${bundle.id}/${asset.id}" (${asset.source}).`, {
          cause: error,
        });
      }
      assets.push({
        ...asset,
        source: released.source,
        metadata: { ...asset.metadata, sha256: released.sha256, byteLength: released.byteLength },
      });
    }
    bundles.push({ ...bundle, assets });
  }
  const manifest = Buffer.from(
    `${JSON.stringify(sortedJson({ schemaVersion: 1, bundles }), null, 2)}\n`,
  );
  const generated = parseAssetCatalog(JSON.parse(manifest.toString('utf8')));
  files.set('catalog.json', manifest);
  return { id: sha256(manifest), catalog: generated, files };
}

/** Publish all release files before atomically replacing the current catalog pointer. */
export async function publishAssetRelease(
  sourceDirectory: string,
  input: unknown,
  outputDirectory: string,
): Promise<{ id: string; catalog: string }> {
  const release = await compileAssetRelease(sourceDirectory, input);
  const output = resolve(outputDirectory);
  const releases = join(output, 'releases');
  await mkdir(releases, { recursive: true });
  if (!(await lstat(releases)).isDirectory())
    throw new Error('The releases path must be a local directory.');
  const staged = await mkdtemp(join(output, '.publish-'));
  const payload = join(staged, 'release');
  const destination = join(releases, release.id);
  const pointer = { id: release.id, catalog: `releases/${release.id}/catalog.json` };

  try {
    await mkdir(payload);
    for (const [file, bytes] of release.files) {
      const target = join(payload, file);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, bytes);
    }
    try {
      await rename(payload, destination);
    } catch (installError) {
      // A retry or concurrent writer may already have installed these exact files.
      try {
        if (!(await lstat(destination)).isDirectory())
          throw new Error('The existing release must be a local directory.');
        for (const [file, bytes] of release.files) {
          if (!bytes.equals(await readFile(join(destination, file))))
            throw new Error(`Existing immutable release differs at ${file}.`);
        }
      } catch (verificationError) {
        throw new AggregateError(
          [installError, verificationError],
          'Unable to install asset release.',
        );
      }
    }
    const stagedPointer = join(staged, 'current.json');
    await writeFile(stagedPointer, `${JSON.stringify(pointer, null, 2)}\n`);
    await rename(stagedPointer, join(output, 'current.json'));
    return pointer;
  } finally {
    if (dirname(staged) === output)
      await rm(staged, { recursive: true, force: true }).catch(() => undefined);
  }
}
