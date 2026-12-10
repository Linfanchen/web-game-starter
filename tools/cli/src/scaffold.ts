import { cp, lstat, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { basename, isAbsolute, join, relative, resolve } from 'node:path';
import { profiles, templates } from './catalog.js';

export interface CreateOptions {
  template?: string;
  profile?: string;
  title?: string;
  port?: string;
}
const excluded = new Set([
  'node_modules',
  'dist',
  'dist-performance',
  'coverage',
  'test-results',
  'playwright-report',
  '.git',
  '.vite',
]);
export async function copyable(path: string): Promise<boolean> {
  const name = basename(path);
  return (
    !excluded.has(name) &&
    !(name.startsWith('.env') && name !== '.env.example') &&
    !/\.(log|tsbuildinfo)$/.test(name) &&
    !(await lstat(path)).isSymbolicLink()
  );
}
async function textFiles(directory: string): Promise<string[]> {
  const result: string[] = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) result.push(...(await textFiles(path)));
    else if (/\.(ts|tsx|js|json|html|css|md)$/.test(entry.name)) result.push(path);
  }
  return result;
}

export async function createApp(root: string, name: string, options: CreateOptions = {}) {
  if (
    !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(name) ||
    /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(name)
  )
    throw new Error('Use a lowercase kebab-case app name, e.g. my-puzzle.');
  const templateId = options.template ?? (options.profile === 'dom-local' ? 'rules' : 'phaser');
  const template = templates.find((item) => item.id === templateId);
  if (!template) throw new Error(`Unknown template: ${templateId}. Run pnpm wgs templates.`);
  if (options.profile && !profiles.some((item) => item.id === options.profile))
    throw new Error(`Unknown runtime profile: ${options.profile}`);
  if (options.profile && options.profile !== template.profile)
    throw new Error(
      `Template ${template.id} requires profile ${template.profile}; ${options.profile} is incompatible or not scaffoldable.`,
    );
  const title =
    options.title ??
    name
      .split('-')
      .map((word) => word[0]!.toUpperCase() + word.slice(1))
      .join(' ');
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,59}$/u.test(title))
    throw new Error(
      'Title must contain 1–60 letters, numbers, spaces, dots, underscores or hyphens.',
    );
  const apps = resolve(root, 'apps');
  const target = resolve(apps, name);
  const within = relative(apps, target);
  if (!within || isAbsolute(within) || within.startsWith('..'))
    throw new Error('Invalid app destination.');
  const used = new Set<number>();
  await mkdir(apps, { recursive: true });
  for (const entry of await readdir(apps, { withFileTypes: true }))
    if (entry.isDirectory()) {
      try {
        const source = await readFile(join(apps, entry.name, 'vite.config.ts'), 'utf8');
        for (const match of source.matchAll(/port:\s*(\d+)/g)) used.add(Number(match[1]));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
    }
  let port = 5173;
  while (used.has(port)) port++;
  if (options.port !== undefined) {
    if (!/^\d+$/.test(options.port)) throw new Error('Port must be an integer.');
    port = Number(options.port);
  }
  if (port < 1024 || port > 65535 || used.has(port))
    throw new Error(`Port ${port} is invalid or already configured by another app.`);
  const source = resolve(apps, template.source);
  const sourceLayout = template.id === 'phaser' ? 'src/game/' : 'src/';
  // Reserve exclusively; cleanup never touches an app that already existed.
  try {
    await mkdir(target);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST')
      throw new Error(`apps/${name} already exists.`);
    throw error;
  }
  try {
    for (const entry of await readdir(source))
      await cp(join(source, entry), join(target, entry), {
        recursive: true,
        errorOnExist: true,
        force: false,
        filter: copyable,
      });
    // The demo's library is workspace navigation, not part of a new Phaser game.
    if (template.id === 'phaser') {
      let gamePage: string | undefined;
      try {
        gamePage = await readFile(join(target, 'gem-runner.html'), 'utf8');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
      if (gamePage !== undefined) {
        await writeFile(
          join(target, 'index.html'),
          gamePage.replace('← 游戏大厅', 'V1.5.0').replace('返回游戏大厅', 'Game home'),
        );
        for (const file of ['gem-runner.html', 'src/hub.ts', 'src/hub.css'])
          await rm(join(target, file), { force: true });
        const configPath = join(target, 'vite.config.ts');
        const config = await readFile(configPath, 'utf8');
        await writeFile(configPath, config.replace(/^\s*game: fileURLToPath\([^\n]+\n/m, ''));
      }
    }
    for (const path of await textFiles(target)) {
      let value = await readFile(path, 'utf8');
      for (const brand of [template.brand, template.brand.toUpperCase()])
        value = value.replaceAll(brand, brand === template.brand ? title : title.toUpperCase());
      for (const key of ['wgs.mosaic.save', 'web-game-starter.demo.save'])
        value = value.replaceAll(key, `wgs.games.${name}.save`);
      value = value
        .replaceAll("'mosaic-1'", `'${name}-1'`)
        .replaceAll("'waypoint-1'", `'${name}-1'`)
        .replaceAll("id: 'gem-runner'", `id: '${name}'`);
      if (basename(path) === 'vite.config.ts')
        value = value.replace(/port:\s*\d+/, `port: ${port}`);
      await writeFile(path, value, 'utf8');
    }
    const packagePath = join(target, 'package.json');
    const manifest = JSON.parse(await readFile(packagePath, 'utf8')) as Record<string, unknown>;
    manifest.name = `@games/${name}`;
    await writeFile(packagePath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    await writeFile(
      join(target, 'README.md'),
      `# ${title}\n\nGenerated from the ${template.id} reference (${template.profile}). This is an app inside the Web Game Starter workspace, not a standalone published package.\n\nRun from the repository root:\n\n\`\`\`bash\npnpm install --no-frozen-lockfile\npnpm --filter @games/${name} dev\npnpm --filter @games/${name} typecheck\npnpm --filter @games/${name} build\npnpm check:architecture\n\`\`\`\n\nOpen http://localhost:${port}. Review and commit the updated shared lockfile before CI.\n\nEdit ${sourceLayout}domain/ for game rules, ${sourceLayout}application/ for use cases, and the browser entry/presentation for composition and visuals. Keep engine/browser APIs outside Domain and Application.\n\n${template.description}\n\nThe package name, visible title, save key (where used), replay game version and dev port are isolated. Review game-specific branding, rules, content and fixture tests before release. The reference tests are retained. Browser E2E servers/scenarios are not generated automatically; add coverage for this app explicitly.\n`,
      'utf8',
    );
    return {
      name,
      title,
      port,
      template: template.id,
      profile: template.profile,
      directory: target,
    };
  } catch (error) {
    // target was resolved and checked under apps, and exclusively created above.
    try {
      await rm(target, { recursive: true, force: true });
    } catch (cleanup) {
      throw new AggregateError([error, cleanup], 'Scaffolding and rollback failed.');
    }
    throw error;
  }
}

export function parseCreateArguments(args: string[]): { name: string; options: CreateOptions } {
  const name = args[0] ?? '';
  const options: CreateOptions = {};
  for (let i = 1; i < args.length; i++) {
    const flag = args[i]!;
    if (!['--template', '--profile', '--title', '--port'].includes(flag))
      throw new Error(`Unknown create option: ${flag}`);
    const key = flag.slice(2) as keyof CreateOptions;
    const value = args[++i];
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${flag}.`);
    if (options[key] !== undefined) throw new Error(`Duplicate option: ${flag}`);
    options[key] = value;
  }
  return { name, options };
}
