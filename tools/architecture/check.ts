import { readdir, readFile } from 'node:fs/promises';
import { isBuiltin } from 'node:module';
import { dirname, extname, isAbsolute, join, relative, resolve } from 'node:path';
import ts from 'typescript';

interface Manifest {
  name?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  exports?: unknown;
}
interface Project {
  directory: string;
  manifest: Manifest;
  options: ts.CompilerOptions;
}
interface ImportReference {
  specifier: string;
  node: ts.Node;
  runtime: boolean;
  lazy: boolean;
}
export interface ArchitectureViolation {
  file: string;
  line: number;
  rule: string;
  message: string;
}

const groups = ['apps', 'packages', 'optional-adapters', 'tools'];
const ignored = new Set([
  'node_modules',
  'dist',
  'dist-performance',
  'coverage',
  'test-results',
  'playwright-report',
  '.git',
  '.vite',
]);
const scripts = /\.(?:[cm]?[jt]sx?)$/;
const sdkNames = new Set([
  'phaser',
  'pixi.js',
  'three',
  '@dimforge/rapier3d-compat',
  'colyseus.js',
]);
const optionalCapabilities = new Set([
  '@wgs/ecs',
  '@wgs/object-pool',
  '@wgs/spatial',
  '@wgs/replay',
  '@wgs/runtime-pixi',
  '@wgs/runtime-three',
  '@wgs/physics-rapier',
  '@wgs/adapter-colyseus',
]);
const browserNames = new Set([
  'window',
  'document',
  'localStorage',
  'sessionStorage',
  'navigator',
  'HTMLElement',
  'HTMLCanvasElement',
  'AudioContext',
  'indexedDB',
  'requestAnimationFrame',
  'Phaser',
]);
const pureDomainPackages = new Set([
  '@wgs/contracts',
  '@wgs/simulation',
  '@wgs/state',
  '@wgs/ecs',
  '@wgs/object-pool',
  '@wgs/spatial',
]);
const browserPackages = new Set([
  '@wgs/runtime-core',
  '@wgs/runtime-phaser',
  '@wgs/runtime-pixi',
  '@wgs/runtime-three',
  '@wgs/input-browser',
  '@wgs/audio-web',
  '@wgs/persistence',
  '@wgs/physics-rapier',
  '@wgs/adapter-colyseus',
]);
const packageAllowLists: Record<string, readonly string[]> = {
  '@wgs/contracts': [],
  '@wgs/kernel': ['@wgs/contracts'],
  '@wgs/simulation': ['@wgs/contracts'],
  '@wgs/runtime-core': ['@wgs/contracts'],
  '@wgs/scenes': ['@wgs/contracts'],
  '@wgs/testkit': ['@wgs/contracts'],
  '@wgs/input-browser': ['@wgs/contracts', '@wgs/input'],
  '@wgs/audio-web': ['@wgs/contracts'],
  '@wgs/ecs': [],
  '@wgs/object-pool': [],
  '@wgs/spatial': [],
  '@wgs/replay': [],
};

function inside(directory: string, file: string): boolean {
  const path = relative(directory, file);
  return (
    path === '' ||
    (!isAbsolute(path) &&
      path !== '..' &&
      !path.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`))
  );
}
function slash(path: string): string {
  return path.replaceAll('\\', '/');
}
function packageName(specifier: string): string {
  return specifier.startsWith('@')
    ? specifier.split('/').slice(0, 2).join('/')
    : specifier.split('/')[0]!;
}
async function entries(directory: string) {
  try {
    return await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}
async function manifestAt(directory: string): Promise<Manifest | undefined> {
  try {
    return JSON.parse(await readFile(join(directory, 'package.json'), 'utf8')) as Manifest;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}
async function filesAt(directory: string): Promise<string[]> {
  const files: string[] = [];
  for (const entry of await entries(directory)) {
    if (ignored.has(entry.name) || entry.isSymbolicLink()) continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await filesAt(path)));
    else if (entry.isFile() && scripts.test(entry.name)) files.push(path);
  }
  return files;
}
function compilerOptions(directory: string): ts.CompilerOptions {
  const config = ts.findConfigFile(directory, ts.sys.fileExists);
  if (!config) return { moduleResolution: ts.ModuleResolutionKind.Bundler, allowJs: true };
  const read = ts.readConfigFile(config, ts.sys.readFile);
  if (read.error) throw new Error(ts.flattenDiagnosticMessageText(read.error.messageText, '\n'));
  return ts.parseJsonConfigFileContent(read.config, ts.sys, dirname(config)).options;
}
function references(source: ts.SourceFile): ImportReference[] {
  const imports: ImportReference[] = [];
  function add(node: ts.Node, value: ts.Expression | undefined, runtime: boolean, lazy = false) {
    if (value && ts.isStringLiteralLike(value))
      imports.push({ specifier: value.text, node, runtime, lazy });
  }
  function visit(node: ts.Node): void {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      const bindings = clause?.namedBindings;
      const typeOnly =
        clause?.isTypeOnly ||
        (clause &&
          !clause.name &&
          bindings &&
          ts.isNamedImports(bindings) &&
          bindings.elements.length > 0 &&
          bindings.elements.every((item) => item.isTypeOnly));
      add(node, node.moduleSpecifier, !typeOnly);
    } else if (ts.isExportDeclaration(node)) {
      const clause = node.exportClause;
      const typeOnly =
        node.isTypeOnly ||
        (clause &&
          ts.isNamedExports(clause) &&
          clause.elements.length > 0 &&
          clause.elements.every((item) => item.isTypeOnly));
      add(node, node.moduleSpecifier, !typeOnly);
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      add(node, node.moduleReference.expression, !node.isTypeOnly);
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      add(node, node.argument.literal as ts.Expression, false);
    } else if (ts.isCallExpression(node)) {
      const dynamic = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      const required = ts.isIdentifier(node.expression) && node.expression.text === 'require';
      if (dynamic || required) add(node, node.arguments[0], true, dynamic);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return imports;
}
function isTest(file: string): boolean {
  return /(?:\.(?:test|spec)\.[cm]?[jt]sx?$|\/(?:tests|__tests__|e2e)\/)/.test(slash(file));
}
function isConfig(file: string): boolean {
  return /(?:^|\/)[^/]*config\.[cm]?[jt]s$/.test(slash(file));
}
function layer(file: string): string | undefined {
  return slash(file)
    .split('/')
    .reverse()
    .find((part) => ['domain', 'application', 'presentation', 'scenes', 'app'].includes(part));
}
function exported(manifest: Manifest, subpath: string): boolean {
  const value = manifest.exports;
  if (!value) return subpath === '.';
  if (typeof value !== 'object' || Array.isArray(value)) return subpath === '.';
  const map = value as Record<string, unknown>;
  if (!Object.keys(map).some((key) => key.startsWith('.'))) return subpath === '.';
  if (Object.hasOwn(map, subpath)) return map[subpath] !== null;
  const matches = Object.entries(map).filter(([key]) => {
    const wildcard = key.indexOf('*');
    return (
      wildcard >= 0 &&
      subpath.startsWith(key.slice(0, wildcard)) &&
      subpath.endsWith(key.slice(wildcard + 1))
    );
  });
  matches.sort(
    ([left], [right]) => right.indexOf('*') - left.indexOf('*') || right.length - left.length,
  );
  return matches.length > 0 && matches[0]![1] !== null;
}
function cycles(graph: Map<string, Set<string>>): string[][] {
  const visited = new Set<string>();
  const active = new Set<string>();
  const stack: string[] = [];
  const found: string[][] = [];
  const seen = new Set<string>();
  function visit(node: string): void {
    if (active.has(node)) {
      const cycle = [...stack.slice(stack.indexOf(node)), node];
      const key = [...new Set(cycle)].sort().join('|');
      if (!seen.has(key)) {
        seen.add(key);
        found.push(cycle);
      }
      return;
    }
    if (visited.has(node)) return;
    visited.add(node);
    active.add(node);
    stack.push(node);
    for (const target of graph.get(node) ?? []) visit(target);
    stack.pop();
    active.delete(node);
  }
  for (const node of graph.keys()) visit(node);
  return found;
}

export async function checkArchitecture(workspaceRoot: string): Promise<ArchitectureViolation[]> {
  const root = resolve(workspaceRoot);
  const findings: ArchitectureViolation[] = [];
  const report = (file: string, rule: string, message: string, line = 1) =>
    findings.push({ file: slash(relative(root, file)), line, rule, message });
  const rootManifest = await manifestAt(root);
  if (!rootManifest) throw new Error('Workspace root package.json is required.');
  const rootProject: Project = {
    directory: root,
    manifest: rootManifest,
    options: compilerOptions(root),
  };
  const projects: Project[] = [];
  for (const group of groups) {
    for (const entry of await entries(join(root, group))) {
      if (!entry.isDirectory() || ignored.has(entry.name)) continue;
      const directory = join(root, group, entry.name);
      const manifest = await manifestAt(directory);
      if (!manifest) {
        if (group !== 'tools')
          report(
            join(directory, 'package.json'),
            'manifest',
            'Workspace directory must declare a package manifest.',
          );
        continue;
      }
      if (!manifest.name)
        report(
          join(directory, 'package.json'),
          'manifest',
          'Workspace package must declare its name.',
        );
      projects.push({ directory, manifest, options: compilerOptions(directory) });
    }
  }
  const names = new Map<string, Project>();
  for (const project of projects) {
    const name = project.manifest.name;
    if (!name) continue;
    if (names.has(name))
      report(
        join(project.directory, 'package.json'),
        'manifest',
        `Duplicate workspace package name: ${name}.`,
      );
    names.set(name, project);
  }
  const ownerOf = (file: string): Project =>
    projects.find((project) => inside(project.directory, file)) ?? rootProject;
  const packageGraph = new Map<string, Set<string>>();
  for (const project of projects) {
    const manifest = project.manifest;
    const dependencies = {
      ...manifest.dependencies,
      ...manifest.optionalDependencies,
      ...manifest.peerDependencies,
    };
    const edges = new Set(Object.keys(dependencies).filter((name) => names.has(name)));
    if (manifest.name) packageGraph.set(manifest.name, edges);
    for (const name of edges) {
      const target = names.get(name)!;
      const targetGroup = slash(relative(root, target.directory)).split('/')[0];
      const sourceGroup = slash(relative(root, project.directory)).split('/')[0];
      if (
        target !== project &&
        (targetGroup === 'apps' || (targetGroup === 'tools' && sourceGroup !== 'tools'))
      ) {
        report(
          join(project.directory, 'package.json'),
          'workspace-direction',
          `${manifest.name} cannot depend on ${name}; apps must stay independent and runtime packages cannot depend on development tools.`,
        );
      }
    }
    for (const [name, version] of Object.entries({
      ...dependencies,
      ...manifest.devDependencies,
    })) {
      if (version.startsWith('workspace:') && !names.has(name))
        report(
          join(project.directory, 'package.json'),
          'workspace-dependency',
          `Unknown workspace dependency ${name}.`,
        );
      if (names.has(name) && !version.startsWith('workspace:'))
        report(
          join(project.directory, 'package.json'),
          'workspace-dependency',
          `Use workspace:* for workspace dependency ${name}.`,
        );
    }
    if (slash(relative(root, project.directory)) === 'apps/demo') {
      for (const name of Object.keys(dependencies))
        if (optionalCapabilities.has(name))
          report(
            join(project.directory, 'package.json'),
            'demo-optional',
            `Optional capability ${name} must not be a default demo dependency.`,
          );
    }
  }
  const sourceFiles = (
    await Promise.all([...groups, 'e2e'].map((group) => filesAt(join(root, group))))
  ).flat();
  for (const entry of await entries(root))
    if (entry.isFile() && scripts.test(entry.name)) sourceFiles.push(join(root, entry.name));
  const fileGraph = new Map<string, Set<string>>();
  const sources = new Set(sourceFiles);
  for (const file of sourceFiles.sort()) {
    const owner = ownerOf(file);
    const manifest = owner.manifest;
    const source = ts.createSourceFile(
      file,
      await readFile(file, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
    );
    const test = isTest(file);
    const tooling = test || isConfig(file) || owner === rootProject;
    const app = slash(relative(root, owner.directory)).startsWith('apps/');
    const sourceLayer =
      app && !test ? layer(relative(join(owner.directory, 'src'), file)) : undefined;
    const location = (node: ts.Node) =>
      source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
    const warn = (node: ts.Node, rule: string, message: string) =>
      report(file, rule, message, location(node));
    const edges = new Set<string>();
    if (!test) fileGraph.set(file, edges);
    for (const imported of references(source)) {
      const { specifier, node, runtime, lazy } = imported;
      const local = specifier.startsWith('.') || isAbsolute(specifier);
      const name = packageName(specifier);
      const builtin = isBuiltin(specifier);
      const target = ts.resolveModuleName(specifier, file, owner.options, ts.sys).resolvedModule;
      const resolvedFile = target
        ? (ts.sys.realpath?.(target.resolvedFileName) ?? target.resolvedFileName)
        : undefined;
      const targetOwner = resolvedFile ? ownerOf(resolvedFile) : names.get(name);
      if (local && resolvedFile && targetOwner !== owner)
        warn(
          node,
          'cross-package-path',
          `Import ${specifier} crosses package boundaries; use the target package's public exports.`,
        );
      if (resolvedFile && !test && runtime && sources.has(resolvedFile) && !isTest(resolvedFile))
        edges.add(resolvedFile);
      if (local && !resolvedFile && (!extname(specifier) || scripts.test(specifier)))
        warn(node, 'unresolved-local', `Cannot resolve local source import ${specifier}.`);
      if (!local && !builtin) {
        const declarations = {
          ...manifest.dependencies,
          ...manifest.optionalDependencies,
          ...manifest.peerDependencies,
          ...(tooling ? manifest.devDependencies : {}),
        };
        const rootTool = tooling && rootManifest.devDependencies?.[name];
        if (
          name !== manifest.name &&
          !declarations[name] &&
          !rootTool &&
          !(resolvedFile && targetOwner === owner)
        )
          warn(
            node,
            'undeclared-dependency',
            `Declare ${name} in ${slash(relative(root, owner.directory)) || 'root'}/package.json${tooling ? ' (or root development tooling)' : ' runtime/peer dependencies'}.`,
          );
        const workspace = names.get(name);
        if (workspace) {
          const subpath = specifier === name ? '.' : `.${specifier.slice(name.length)}`;
          if (!exported(workspace.manifest, subpath))
            warn(node, 'public-exports', `${specifier} is not a public workspace export.`);
          if (
            !test &&
            !isConfig(file) &&
            owner !== workspace &&
            owner !== rootProject &&
            manifest.name
          )
            packageGraph.get(manifest.name)?.add(name);
        }
      }
      if (!test && manifest.name && manifest.name in packageAllowLists && !local) {
        const allowed = packageAllowLists[manifest.name]!;
        const forbidden =
          manifest.name === '@wgs/contracts' ||
          sdkNames.has(name) ||
          builtin ||
          ((names.has(name) || name.startsWith('@wgs/')) && !allowed.includes(name));
        if (forbidden)
          warn(node, 'package-boundary', `${manifest.name} cannot depend on ${specifier}.`);
      }
      if (!test && manifest.name === '@wgs/simulation' && sdkNames.has(name))
        warn(node, 'package-boundary', 'Simulation must not depend on engine/network SDKs.');
      if (
        !test &&
        inside(join(root, 'optional-adapters'), file) &&
        sdkNames.has(name) &&
        runtime &&
        !lazy
      )
        warn(
          node,
          'lazy-sdk',
          `Load optional SDK ${name} with dynamic import(); runtime imports, re-exports and require() are forbidden.`,
        );
      if (sourceLayer === 'domain' || sourceLayer === 'application') {
        if (
          builtin ||
          sdkNames.has(name) ||
          browserPackages.has(name) ||
          (sourceLayer === 'domain' && names.has(name) && !pureDomainPackages.has(name))
        )
          warn(
            node,
            'app-layer',
            `${sourceLayer} cannot import platform or concrete infrastructure ${specifier}; use ports.`,
          );
        if (resolvedFile && targetOwner === owner) {
          const targetLayer = layer(relative(join(owner.directory, 'src'), resolvedFile));
          const allowed = sourceLayer === 'domain' ? ['domain'] : ['domain', 'application'];
          if (!targetLayer || !allowed.includes(targetLayer))
            warn(
              node,
              'app-layer',
              `${sourceLayer} cannot import ${targetLayer ?? 'unlayered app code'} (${specifier}). Keep shared pure models in domain and application ports in application.`,
            );
        }
      }
    }
    if (sourceLayer === 'domain' || sourceLayer === 'application') {
      function inspect(node: ts.Node): void {
        if (ts.isIdentifier(node) && browserNames.has(node.text)) {
          const parent = node.parent;
          const propertyName =
            (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
            ((ts.isPropertyAssignment(parent) || ts.isPropertySignature(parent)) &&
              parent.name === node);
          if (!propertyName)
            warn(
              node,
              'browser-api',
              `${sourceLayer} cannot reference browser/engine identifier ${node.text}.`,
            );
        }
        if (
          (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) &&
          node.expression.getText(source) === 'globalThis'
        ) {
          const name = ts.isPropertyAccessExpression(node)
            ? node.name.text
            : node.argumentExpression && ts.isStringLiteralLike(node.argumentExpression)
              ? node.argumentExpression.text
              : undefined;
          if (name && browserNames.has(name))
            warn(node, 'browser-api', `${sourceLayer} cannot reference globalThis.${name}.`);
        }
        ts.forEachChild(node, inspect);
      }
      inspect(source);
    }
  }
  for (const cycle of cycles(packageGraph))
    report(
      join(names.get(cycle[0]!)!.directory, 'package.json'),
      'package-cycle',
      `Workspace dependency cycle: ${cycle.join(' -> ')}.`,
    );
  for (const cycle of cycles(fileGraph))
    report(
      cycle[0]!,
      'source-cycle',
      `Runtime source cycle: ${cycle.map((file) => slash(relative(root, file))).join(' -> ')}.`,
    );
  return findings.sort(
    (a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.rule.localeCompare(b.rule),
  );
}
