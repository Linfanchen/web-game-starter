import { cp, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '../../..');
const [command = 'help', ...args] = process.argv.slice(2);

const profiles = [
  {
    id: '2d-phaser-local',
    description: 'Default 2D game using Phaser; scaffoldable today.',
    status: 'scaffoldable',
  },
  {
    id: '2d-pixi-local',
    description: 'PixiJS runtime lifecycle adapter is available; app composition template is not yet scaffolded.',
    status: 'adapter-only',
  },
  {
    id: '3d-three-local',
    description: 'Three.js runtime lifecycle adapter is available; app composition template is not yet scaffolded.',
    status: 'adapter-only',
  },
  {
    id: '3d-three-physics',
    description: 'Three.js plus optional Rapier physics; profile composition remains future work.',
    status: 'adapter-only',
  },
  {
    id: '2d-phaser-online',
    description: 'Phaser plus optional Colyseus client; authoritative server remains separate.',
    status: 'adapter-only',
  },
  {
    id: 'headless-simulation',
    description: 'Headless simulation host for workers and server execution.',
    status: 'planned',
  },
] as const;

function printHelp(): void {
  console.log(`
web-game-starter CLI

Commands:
  pnpm wgs doctor                              Check local Node/pnpm environment
  pnpm wgs profiles                            List runtime profiles and readiness
  pnpm wgs create <name> [--profile <profile>] Create a game app
  pnpm wgs help                                Show this help

Only the 2d-phaser-local profile is currently scaffoldable. Other profiles are
explicit extension targets and require their own composition templates.
`);
}

function parseVersion(version: string): [number, number, number] {
  const match = version.match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) throw new Error(`Unable to parse Node.js version: ${version}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

async function doctor(): Promise<void> {
  const [major, minor] = parseVersion(process.versions.node);
  console.log(`Node.js: ${process.version}`);
  if (major < 20 || (major === 20 && minor < 19)) {
    console.error('Node.js 20.19+ is required. Node.js 22 LTS is recommended.');
    process.exitCode = 1;
  } else {
    console.log('Node.js version: OK');
  }

  try {
    const { execFileSync } = await import('node:child_process');
    const version = execFileSync('pnpm', ['--version'], { encoding: 'utf8' }).trim();
    console.log(`pnpm: ${version}`);
    const pnpmMajor = Number(version.split('.')[0]);
    if (pnpmMajor !== 10) {
      console.error('This repository pins pnpm 10.12.1. Use the project packageManager version.');
      process.exitCode = 1;
    }
  } catch {
    console.error('pnpm was not found. Run corepack enable and activate pnpm 10.12.1.');
    process.exitCode = 1;
  }
}

function listProfiles(): void {
  for (const profile of profiles) {
    console.log(`${profile.id.padEnd(24)} ${profile.status.padEnd(16)} ${profile.description}`);
  }
}

async function createApp(name: string, profile: string): Promise<void> {
  if (profile !== '2d-phaser-local') {
    const known = profiles.find((item) => item.id === profile);
    if (!known) throw new Error(`Unknown runtime profile: ${profile}`);
    throw new Error(`Profile "${profile}" is not scaffoldable yet. Use 2d-phaser-local or implement its composition template first.`);
  }

  const slug = name.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-+|-+$/g, '').replace(/-+/g, '-');
  if (!slug) throw new Error('Please provide a valid app name, e.g. my-puzzle.');
  if (slug === 'demo') throw new Error('Choose an app name other than "demo".');

  const appsDirectory = resolve(repoRoot, 'apps');
  const target = resolve(appsDirectory, slug);
  const relativeTarget = relative(appsDirectory, target);
  if (relativeTarget.startsWith('..') || isAbsolute(relativeTarget)) throw new Error('Invalid app destination.');
  const template = resolve(appsDirectory, 'demo');

  try {
    await stat(target);
    throw new Error(`apps/${slug} already exists.`);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }

  await mkdir(appsDirectory, { recursive: true });
  await cp(template, target, { recursive: true, errorOnExist: true, force: false });
  const packagePath = resolve(target, 'package.json');
  const packageJson = JSON.parse(await readFile(packagePath, 'utf8')) as Record<string, unknown>;
  packageJson.name = `@games/${slug}`;
  await writeFile(packagePath, `${JSON.stringify(packageJson, null, 2)}\n`, 'utf8');

  console.log(`Created apps/${slug} using profile ${profile}.`);
  console.log(`Next: pnpm install && pnpm --filter @games/${slug} dev`);
}

function getOption(name: string, fallback: string): string {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] ?? fallback : fallback;
}

async function main(): Promise<void> {
  switch (command) {
    case 'doctor':
      await doctor();
      break;
    case 'profiles':
      listProfiles();
      break;
    case 'create':
      await createApp(args[0] ?? '', getOption('--profile', '2d-phaser-local'));
      break;
    case 'help':
    case '--help':
    case '-h':
      printHelp();
      break;
    default:
      printHelp();
      process.exitCode = 1;
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
