import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { cpus, release, totalmem } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { chromium, type Browser, type CDPSession } from '@playwright/test';
import { build, preview, type PreviewServer } from 'vite';
import ts from 'typescript';
import { budgetWarnings, budgets, summarize, type BrowserSamples } from './metrics.js';
import { preparePuzzle, prepareTower, puzzleScenario, towerScenario } from './scenarios.js';
import {
  startDiagnostics,
  type BrowserDiagnosticCapture,
  type DiagnosticSummary,
} from './diagnostics.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const execute = promisify(execFile);
const args = process.argv.slice(2);
let runs = 3;
let enforce = false;
let cpuRate = 1;
let trace = false;
let selectedGame = 'all';
let selectedProfile = 'all';
for (let index = 0; index < args.length; index++) {
  const arg = args[index];
  if (arg === '--enforce') enforce = true;
  else if (arg === '--trace') trace = true;
  else if (arg === '--game' || arg === '--profile') {
    const value = args[++index];
    const allowed =
      arg === '--game' ? ['all', 'puzzle', 'tower-defense'] : ['all', 'desktop', 'touch-viewport'];
    if (!value || !allowed.includes(value))
      throw new Error(`${arg} requires one of ${allowed.join(', ')}.`);
    if (arg === '--game') selectedGame = value;
    else selectedProfile = value;
  } else if (arg === '--runs' || arg === '--cpu-rate') {
    const value = Number(args[++index]);
    if (!Number.isInteger(value) || value < 1 || value > 10)
      throw new Error(`${arg} requires an integer from 1 to 10.`);
    if (arg === '--runs') runs = value;
    else cpuRate = value;
  } else throw new Error(`Unknown performance option: ${arg}`);
}

async function fingerprint() {
  const hash = createHash('sha256');
  const visit = async (directory: string): Promise<void> => {
    for (const entry of (await readdir(directory, { withFileTypes: true })).sort((a, b) =>
      a.name.localeCompare(b.name),
    )) {
      if (['node_modules', 'dist', 'dist-performance', '.vite'].includes(entry.name)) continue;
      const path = join(directory, entry.name);
      if (entry.isDirectory()) await visit(path);
      else if (entry.isFile() && /\.(ts|json|html|css|svg)$/.test(path)) {
        hash.update(relative(root, path).replaceAll('\\', '/'));
        hash.update(await readFile(path));
      }
    }
  };
  for (const path of ['apps/puzzle', 'apps/tower-defense', 'packages', 'tools/performance'])
    await visit(join(root, path));
  for (const path of ['package.json', 'pnpm-lock.yaml', 'tsconfig.base.json'])
    hash.update(await readFile(join(root, path)));
  const commit = await execute('git', ['rev-parse', 'HEAD'], { cwd: root })
    .then((result) => result.stdout.trim())
    .catch(() => null);
  const dirty = await execute('git', ['status', '--porcelain'], { cwd: root })
    .then((result) => Boolean(result.stdout.trim()))
    .catch(() => null);
  return { sha256: hash.digest('hex'), commit, dirty };
}
async function browserMetrics(session: CDPSession) {
  const response = (await session.send('Performance.getMetrics')) as {
    metrics: { name: string; value: number }[];
  };
  const selected = new Set([
    'JSHeapUsedSize',
    'JSHeapTotalSize',
    'Nodes',
    'LayoutCount',
    'RecalcStyleCount',
    'TaskDuration',
  ]);
  return Object.fromEntries(
    response.metrics
      .filter((metric) => selected.has(metric.name))
      .map((metric) => [metric.name, metric.value]),
  );
}

async function main() {
  const timestamp = new Date().toISOString();
  const directory = join(root, 'test-results/performance', timestamp.replaceAll(/[:.]/g, '-'));
  await mkdir(directory, { recursive: true });
  const report = {
    schemaVersion: 2,
    timestamp,
    status: 'running',
    source: await fingerprint(),
    environment: {
      node: process.version,
      platform: process.platform,
      osRelease: release(),
      arch: process.arch,
      cpu: cpus()[0]?.model,
      logicalCpus: cpus().length,
      ramBytes: totalmem(),
      browser: '',
      channel: process.env.PLAYWRIGHT_CHANNEL ?? 'bundled-chromium',
      headless: true,
      cpuRate,
    },
    method: {
      build: 'Vite production --mode performance; isolated dist-performance output',
      warmupMs: 1500,
      runs,
      serial: true,
      seed: 20261209,
      selectedGame,
      selectedProfile,
      diagnostics: trace
        ? 'CDP renderer timeline + 1 ms CPU sampling; diagnostic timing includes profiler overhead'
        : 'disabled',
      frameMetric: 'rAF intervals; not GPU execution time',
      inputMetric:
        'trusted click/tap capture to second rAF; not INP or verified pixel presentation',
      memoryMetric: 'CDP heap before/after scenario, no forced GC; not a leak proof',
    },
    budgets,
    trials: [] as {
      game: string;
      profile: string;
      run: number;
      browserEnvironment: unknown;
      workload: unknown;
      summary: ReturnType<typeof summarize>;
      warnings: string[];
      memory: { before: Record<string, number>; after: Record<string, number> };
      rawFile: string;
      diagnostics?: DiagnosticSummary;
    }[],
    error: null as string | null,
  };
  const servers: PreviewServer[] = [];
  let browser: Browser | undefined;
  try {
    for (const [app, port] of [
      ['puzzle', 4274],
      ['tower-defense', 4275],
    ] as const) {
      if (selectedGame !== 'all' && selectedGame !== app) continue;
      const appRoot = join(root, 'apps', app);
      await build({
        root: appRoot,
        mode: 'performance',
        build: { outDir: 'dist-performance' },
        logLevel: 'warn',
      });
      servers.push(
        await preview({
          root: appRoot,
          mode: 'performance',
          build: { outDir: 'dist-performance' },
          preview: { host: '127.0.0.1', port, strictPort: true },
          logLevel: 'warn',
        }),
      );
    }
    browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL, headless: true });
    report.environment.browser = browser.version();
    const probe = ts.transpileModule(
      await readFile(join(root, 'tools/performance/browser-probe.ts'), 'utf8'),
      { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } },
    ).outputText;
    for (const profile of [
      { name: 'desktop', viewport: { width: 1280, height: 900 }, hasTouch: false },
      { name: 'touch-viewport', viewport: { width: 390, height: 844 }, hasTouch: true },
    ].filter((profile) => selectedProfile === 'all' || profile.name === selectedProfile))
      for (let run = 1; run <= runs; run++)
        for (const game of ['puzzle', 'tower-defense']) {
          if (selectedGame !== 'all' && selectedGame !== game) continue;
          console.log(`[performance] ${profile.name} ${game} ${run}/${runs}`);
          const context = await browser.newContext({
            viewport: profile.viewport,
            hasTouch: profile.hasTouch,
            deviceScaleFactor: 1,
            reducedMotion: 'no-preference',
          });
          let capture: BrowserDiagnosticCapture | undefined;
          let failure: unknown;
          let failed = false;
          const cleanupErrors: unknown[] = [];
          try {
            const page = await context.newPage();
            page.setDefaultTimeout(15000);
            const errors: string[] = [];
            page.on('pageerror', (error) => errors.push(error.message));
            page.on('console', (message) => {
              if (message.type() === 'error') errors.push(message.text());
            });
            await page.addInitScript({ content: probe });
            const session = await context.newCDPSession(page);
            await session.send('Performance.enable');
            await session.send('Emulation.setCPUThrottlingRate', { rate: cpuRate });
            if (game === 'puzzle')
              await preparePuzzle(page, 'http://127.0.0.1:4274', profile.hasTouch);
            else await prepareTower(page, 'http://127.0.0.1:4275');
            const before = await browserMetrics(session);
            if (trace)
              capture = await startDiagnostics(
                session,
                root,
                game,
                directory,
                `${profile.name}-${game}-${run}`,
              );
            await page.evaluate(() => window.__wgsPerformance.start());
            const workload =
              game === 'puzzle'
                ? await puzzleScenario(page, profile.hasTouch)
                : await towerScenario(page, profile.hasTouch);
            await page.waitForTimeout(200);
            const samples: BrowserSamples = await page.evaluate(() =>
              window.__wgsPerformance.stop(),
            );
            const after = await browserMetrics(session);
            const rawFile = `${profile.name}-${game}-${run}.json`;
            await writeFile(join(directory, rawFile), `${JSON.stringify(samples)}\n`);
            const diagnostics = await capture?.stop();
            if (errors.length) throw new Error(`Browser errors: ${errors.join('; ')}`);
            const summary = summarize(samples);
            if (
              game === 'tower-defense' &&
              (!summary.tower ||
                summary.tower.activeFrames < 60 ||
                !summary.engine ||
                summary.engine.activeFrames < 60 ||
                summary.tower.peakEnemies < 1 ||
                summary.tower.shots < 1)
            )
              throw new Error('Missing active tower measurements.');
            const browserEnvironment = await page.evaluate(() => {
              const canvas = document.createElement('canvas');
              const gl = canvas.getContext('webgl');
              const debug = gl?.getExtension('WEBGL_debug_renderer_info');
              const gpu = debug
                ? {
                    vendor: gl!.getParameter(debug.UNMASKED_VENDOR_WEBGL) as string,
                    renderer: gl!.getParameter(debug.UNMASKED_RENDERER_WEBGL) as string,
                  }
                : null;
              gl?.getExtension('WEBGL_lose_context')?.loseContext();
              return {
                userAgent: navigator.userAgent,
                viewport: { width: innerWidth, height: innerHeight },
                dpr: devicePixelRatio,
                hardwareConcurrency: navigator.hardwareConcurrency,
                touchPoints: navigator.maxTouchPoints,
                gpu,
                visibility: document.visibilityState,
              };
            });
            const warnings = budgetWarnings(summary);
            report.trials.push({
              game,
              profile: profile.name,
              run,
              browserEnvironment,
              workload,
              summary,
              warnings,
              memory: { before, after },
              rawFile,
              diagnostics,
            });
            console.log(
              `  frame p95=${summary.frames.p95?.toFixed(2)} ms; input p95=${summary.clickToTwoRafMs.p95?.toFixed(2)} ms; ${warnings.length} budget warning(s)`,
            );
            if (summary.engine)
              console.log(
                `  engine p95=${summary.engine.totalMs.p95?.toFixed(2)} ms; render submission p95=${summary.engine.renderMs.p95?.toFixed(2)} ms`,
              );
            if (diagnostics)
              console.log(
                `  timeline=${diagnostics.files.trace}; CPU=${diagnostics.files.cpu}; attribution=${diagnostics.files.summary}`,
              );
          } catch (error) {
            failed = true;
            failure = error;
          } finally {
            try {
              await capture?.stop();
            } catch (error) {
              if (!failed || error !== failure) cleanupErrors.push(error);
            }
            try {
              await context.close();
            } catch (error) {
              cleanupErrors.push(error);
            }
          }
          if (cleanupErrors.length)
            throw new AggregateError(
              [...(failed ? [failure] : []), ...cleanupErrors],
              'Performance trial and cleanup failed.',
            );
          if (failed) throw failure;
        }
    report.status = report.trials.some((trial) => trial.warnings.length)
      ? 'budget-warnings'
      : 'passed';
    if (enforce && report.status !== 'passed') process.exitCode = 1;
  } catch (error) {
    report.status = 'failed';
    report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
    process.exitCode = 1;
  } finally {
    const cleanup = await Promise.allSettled([
      browser?.close(),
      ...servers.map((server) => server.close()),
    ]);
    const failures = cleanup.filter((result) => result.status === 'rejected');
    if (failures.length) {
      report.status = 'failed';
      report.error = `${report.error ?? ''}\nCleanup failed: ${JSON.stringify(failures)}`;
      process.exitCode = 1;
    }
    await writeFile(join(directory, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
    const rows = report.trials.map(
      (trial) =>
        `| ${trial.profile} | ${trial.game} | ${trial.run} | ${trial.summary.frames.p95?.toFixed(2)} | ${trial.summary.frames.p99?.toFixed(2)} | ${trial.summary.clickToTwoRafMs.p95?.toFixed(2)} | ${trial.summary.longTasks.samples} | ${trial.summary.tower?.activeUpdateMs.p95?.toFixed(2) ?? '—'} | ${trial.summary.engine?.totalMs.p95?.toFixed(2) ?? '—'} | ${trial.summary.engine?.renderMs.p95?.toFixed(2) ?? '—'} | ${trial.warnings.length} |`,
    );
    const diagnosticLinks = report.trials.flatMap((trial) =>
      trial.diagnostics
        ? [
            `- ${trial.profile}/${trial.game}/${trial.run}: [timeline](${trial.diagnostics.files.trace}), [CPU profile](${trial.diagnostics.files.cpu}), [mapped attribution](${trial.diagnostics.files.summary})`,
          ]
        : [],
    );
    await writeFile(
      join(directory, 'summary.md'),
      `# Real Game Performance Run\n\n${timestamp} — ${report.status}\n\nBrowser: ${report.environment.browser}; channel: ${report.environment.channel}; CPU rate: ${cpuRate}; source: ${report.source.sha256}\n\n| Profile | Game | Run | Frame p95 ms | Frame p99 ms | Click-to-two-rAF p95 ms | Long tasks | Tower update p95 ms | Engine p95 ms | Render submission p95 ms | Warnings |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |\n${rows.join('\n')}\n\n${diagnosticLinks.join('\n')}\n\nRead report.json for environment, workload assertions, heap counters, budgets and warnings. Raw per-run observations are adjacent JSON files. Touch viewport is desktop emulation, not mobile hardware. Engine phases measure CPU submission, not GPU completion. Traced measurements include profiler overhead; compare with a separate untraced run.\n${report.error ?? ''}\n`,
    );
    console.log(`Performance report: ${relative(root, directory)} (${report.status})`);
    if (report.error) console.error(report.error);
  }
}
await main();
