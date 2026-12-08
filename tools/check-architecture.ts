import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const violations: string[] = [];

async function collectTypeScriptFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await collectTypeScriptFiles(path));
    else if (entry.isFile() && path.endsWith('.ts')) files.push(path);
  }
  return files;
}

async function checkFiles(): Promise<void> {
  const packageDirectories = [
    'packages/contracts/src', 'packages/kernel/src', 'packages/simulation/src',
    'packages/testkit/src', 'packages/runtime-core/src', 'packages/scenes/src',
    'packages/ecs/src', 'packages/object-pool/src', 'packages/spatial/src', 'packages/replay/src',
  ];
  for (const directory of packageDirectories) {
    for (const file of await collectTypeScriptFiles(join(root, directory))) {
      const source = await readFile(file, 'utf8');
      const imports = [...source.matchAll(/(?:from\s*|import\s*\()\s*['"]([^'"]+)['"]/g)].map((match) => match[1]!);
      for (const specifier of imports) {
        if (directory === 'packages/contracts/src' && !specifier.startsWith('./')) {
          violations.push(`${relative(root, file)}: contracts must not import external or workspace packages (${specifier}).`);
        }
        if (directory === 'packages/kernel/src' && specifier.startsWith('@wgs/') && specifier !== '@wgs/contracts') {
          violations.push(`${relative(root, file)}: kernel may only depend on @wgs/contracts (${specifier}).`);
        }
        if (directory === 'packages/simulation/src' && /phaser|pixi|three|rapier|colyseus/i.test(specifier)) {
          violations.push(`${relative(root, file)}: simulation must not depend on an engine or network SDK (${specifier}).`);
        }
        if (directory === 'packages/runtime-core/src' && specifier.startsWith('@wgs/') && specifier !== '@wgs/contracts') {
          violations.push(`${relative(root, file)}: runtime-core may only depend on @wgs/contracts (${specifier}).`);
        }
        if (directory === 'packages/scenes/src' && specifier.startsWith('@wgs/') && specifier !== '@wgs/contracts') {
          violations.push(`${relative(root, file)}: scenes may only depend on @wgs/contracts (${specifier}).`);
        }
        if (directory === 'packages/testkit/src' && /@wgs\/(?:persistence|kernel|runtime-|assets|state)/.test(specifier)) {
          violations.push(`${relative(root, file)}: testkit must not depend on higher-level framework packages (${specifier}).`);
        }
      }
    }
  }

  for (const [directory, allowed] of [['packages/input-browser/src', new Set(['@wgs/input', '@wgs/contracts'])], ['packages/audio-web/src', new Set(['@wgs/contracts'])]] as const) {
    for (const file of await collectTypeScriptFiles(join(root, directory))) {
      const source = await readFile(file, 'utf8');
      const imports = [...source.matchAll(/(?:from\s*|import\s*\()\s*['"]([^'"]+)['"]/g)].map((match) => match[1]!);
      for (const specifier of imports) {
        if (specifier.startsWith('@wgs/') && !allowed.has(specifier)) {
          violations.push(`${relative(root, file)}: ${directory} has a forbidden framework dependency (${specifier}).`);
        }
      }
    }
  }

  const domainFiles = await collectTypeScriptFiles(join(root, 'apps/demo/src/game/domain'));
  for (const file of domainFiles) {
    const source = (await readFile(file, 'utf8')).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    if (/\b(?:window|document|localStorage|HTMLElement|Phaser)\b/.test(source)) {
      violations.push(`${relative(root, file)}: domain logic must remain independent of browser and engine APIs.`);
    }
    if (/from\s*['"]@wgs\/runtime-phaser['"]/.test(source)) {
      violations.push(`${relative(root, file)}: domain logic must not import the Phaser runtime.`);
    }
  }

  const demoPackage = JSON.parse(await readFile(join(root, 'apps/demo/package.json'), 'utf8')) as { dependencies?: Record<string, string> };
  const demoDependencies = Object.keys(demoPackage.dependencies ?? {});
  for (const optionalPackage of ['@wgs/ecs', '@wgs/object-pool', '@wgs/spatial', '@wgs/replay', '@wgs/runtime-pixi', '@wgs/runtime-three', '@wgs/physics-rapier', '@wgs/adapter-colyseus']) {
    if (demoDependencies.includes(optionalPackage)) {
      violations.push(`apps/demo/package.json: optional capability ${optionalPackage} must not be a default Demo dependency.`);
    }
  }

  for (const directory of ['optional-adapters/runtime-pixi/src', 'optional-adapters/runtime-three/src', 'optional-adapters/physics-rapier/src', 'optional-adapters/adapter-colyseus/src']) {
    for (const file of await collectTypeScriptFiles(join(root, directory))) {
      const source = await readFile(file, 'utf8');
      if (/^\s*import\s+.*\s+from\s+['"](?:pixi\.js|three|@dimforge\/rapier3d-compat|colyseus\.js)['"]/m.test(source)) {
        violations.push(`${relative(root, file)}: optional SDKs must be loaded lazily, not as static imports.`);
      }
    }
  }
}

await checkFiles();
if (violations.length > 0) {
  console.error('Architecture boundary check failed:');
  for (const violation of violations) console.error(`- ${violation}`);
  process.exitCode = 1;
} else {
  console.log('Architecture boundary check passed.');
}
