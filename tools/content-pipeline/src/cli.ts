import { readFile } from 'node:fs/promises';
import { publishAssetRelease } from './index.js';

async function main(): Promise<void> {
  const [source, catalog, output, ...extra] = process.argv.slice(2);
  if (!source || !catalog || !output || extra.length)
    throw new Error('Usage: pnpm content:publish <source-dir> <catalog.json> <output-dir>');
  const input: unknown = JSON.parse(await readFile(catalog, 'utf8'));
  const published = await publishAssetRelease(source, input, output);
  console.log(`Published ${published.catalog}`);
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
