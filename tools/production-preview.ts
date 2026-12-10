import { cp, mkdir, mkdtemp } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { preview } from 'vite';

const output = resolve('test-results');
await mkdir(output, { recursive: true });
const staging = await mkdtemp(join(output, 'production-site-'));
const site = join(staging, 'dist');
await mkdir(site);
const mounts = [
  ['demo', ''],
  ['puzzle', 'puzzle'],
  ['tower-defense', 'tower-defense'],
] as const;
await Promise.all(
  mounts.map(([app, path]) =>
    cp(resolve('apps', app, 'dist'), join(site, path), { recursive: true }),
  ),
);

await preview({
  root: staging,
  configFile: false,
  appType: 'mpa',
  preview: { host: '127.0.0.1', port: 4180, strictPort: true },
});
