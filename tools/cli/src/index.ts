import { profiles, templates } from './catalog.js';
import { createApp, parseCreateArguments } from './scaffold.js';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '../../..');
const [command = 'help', ...args] = process.argv.slice(2);

function printHelp(): void {
  console.log(`
web-game-starter CLI

Commands:
  pnpm wgs doctor                              Check local Node/pnpm environment
  pnpm wgs profiles                            List runtime profiles and readiness
  pnpm wgs templates                           Compare game templates
  pnpm wgs create <name> [--template rules|fixed-step|phaser]
      [--profile <profile>] [--title <title>] [--port <port>]
  pnpm wgs help                                Show this help

Templates: rules (DOM puzzle), fixed-step (Phaser tower defense), phaser (legacy default).
Examples:
  pnpm wgs create my-puzzle --template rules
  pnpm wgs create my-defense --template fixed-step --port 5180
Pixi/Three/online/headless composition templates are not yet scaffoldable.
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

async function main(): Promise<void> {
  switch (command) {
    case 'doctor':
      await doctor();
      break;
    case 'profiles':
      listProfiles();
      break;
    case 'templates':
      for (const item of templates)
        console.log(`${item.id.padEnd(16)} ${item.profile.padEnd(20)} ${item.description}`);
      break;
    case 'create': {
      const { name, options } = parseCreateArguments(args);
      const result = await createApp(repoRoot, name, options);
      console.log(
        `Created apps/${result.name} using ${result.template} (${result.profile}) on port ${result.port}.`,
      );
      console.log(
        `Next: pnpm install --no-frozen-lockfile && pnpm --filter @games/${result.name} dev`,
      );
      break;
    }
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
