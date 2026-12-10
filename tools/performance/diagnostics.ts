import { createHash } from 'node:crypto';
import { open, readFile, rename, writeFile } from 'node:fs/promises';
import { basename, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { CDPSession } from '@playwright/test';
import { originalPositionFor, TraceMap } from '@jridgewell/trace-mapping';
import {
  analyzeCpuProfile,
  analyzeTrace,
  type CpuProfile,
  type ProfileFrame,
} from './trace-analysis.js';

const categories = [
  'toplevel',
  'devtools.timeline',
  'v8',
  'blink.user_timing',
  'disabled-by-default-devtools.timeline',
  'disabled-by-default-devtools.timeline.frame',
];
export type BrowserDiagnosticCapture = Awaited<ReturnType<typeof startDiagnostics>>;
export type DiagnosticSummary = Awaited<ReturnType<BrowserDiagnosticCapture['stop']>>;
interface TraceComplete {
  stream?: string;
  dataLossOccurred?: boolean;
}

async function sourceMapper(root: string, app: string) {
  const cache = new Map<string, { map: TraceMap; sha256: string }>();
  const mapFrame = async (frame: ProfileFrame) => {
    if (!frame.url || frame.lineNumber < 0 || frame.columnNumber < 0) return null;
    let url: URL;
    try {
      url = new URL(frame.url);
    } catch {
      return null;
    }
    if (
      url.hostname !== '127.0.0.1' ||
      !url.pathname.startsWith('/assets/') ||
      !url.pathname.endsWith('.js')
    )
      return null;
    const filename = basename(url.pathname);
    let entry = cache.get(filename);
    if (!entry) {
      const path = join(root, 'apps', app, 'dist-performance/assets', `${filename}.map`);
      try {
        const data = await readFile(path, 'utf8');
        entry = {
          map: new TraceMap(data, pathToFileURL(path).href),
          sha256: createHash('sha256').update(data).digest('hex'),
        };
        cache.set(filename, entry);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw error;
      }
    }
    const original = originalPositionFor(entry.map, {
      line: frame.lineNumber + 1,
      column: frame.columnNumber,
    });
    if (!original.source || original.line === null || original.column === null) return null;
    const source = original.source.startsWith('file:')
      ? relative(root, fileURLToPath(original.source)).replaceAll('\\', '/')
      : original.source;
    return {
      source,
      line: original.line,
      column: original.column + 1,
      functionName: original.name ?? frame.functionName,
    };
  };
  return {
    mapFrame,
    metadata: () => [...cache].map(([bundle, { sha256 }]) => ({ bundle, mapSha256: sha256 })),
  };
}

async function saveTrace(session: CDPSession, handle: string, path: string) {
  const temporary = `${path}.partial`;
  const file = await open(temporary, 'wx');
  let bytes = 0;
  const errors: unknown[] = [];
  try {
    while (true) {
      const chunk = (await session.send('IO.read', { handle, size: 1024 * 1024 })) as {
        data: string;
        base64Encoded?: boolean;
        eof: boolean;
      };
      const buffer = Buffer.from(chunk.data, chunk.base64Encoded ? 'base64' : 'utf8');
      bytes += buffer.byteLength;
      if (bytes > 128 * 1024 * 1024)
        throw new Error('Diagnostic trace exceeded 128 MiB; narrow the workload.');
      await file.writeFile(buffer);
      if (chunk.eof) break;
    }
  } catch (error) {
    errors.push(error);
  } finally {
    const cleanup = await Promise.allSettled([file.close(), session.send('IO.close', { handle })]);
    for (const result of cleanup) if (result.status === 'rejected') errors.push(result.reason);
  }
  if (errors.length) throw new AggregateError(errors, 'Failed to save or close diagnostic trace.');
  await rename(temporary, path);
  return bytes;
}

/** CDP tracing/profile lifecycle. One serial page at a time; stop results are cached for cleanup callers. */
export async function startDiagnostics(
  session: CDPSession,
  root: string,
  app: string,
  directory: string,
  prefix: string,
) {
  let tracing = false,
    profiling = false;
  let completed!: (value: TraceComplete) => void;
  const completion = new Promise<TraceComplete>((resolve) => {
    completed = resolve;
  });
  const listener = (value: TraceComplete) => completed(value);
  session.on('Tracing.tracingComplete', listener);
  let operation: Promise<Awaited<ReturnType<typeof finish>>> | undefined;
  async function finish() {
    let cpu: CpuProfile | undefined;
    let traceInfo: TraceComplete | undefined;
    const errors: unknown[] = [];
    if (profiling) {
      profiling = false;
      try {
        cpu = ((await session.send('Profiler.stop')) as { profile: CpuProfile }).profile;
      } catch (error) {
        errors.push(error);
      }
    }
    if (tracing) {
      tracing = false;
      let timeout: ReturnType<typeof setTimeout> | undefined;
      try {
        await session.send('Tracing.end');
        traceInfo = await Promise.race([
          completion,
          new Promise<never>((_resolve, reject) => {
            timeout = setTimeout(
              () => reject(new Error('Timed out stopping diagnostic trace.')),
              15000,
            );
          }),
        ]);
      } catch (error) {
        errors.push(error);
      } finally {
        clearTimeout(timeout);
      }
    }
    session.off('Tracing.tracingComplete', listener);
    if (errors.length) throw new AggregateError(errors, 'Could not finish browser diagnostics.');
    if (!cpu || !traceInfo?.stream) throw new Error('Diagnostic capture is incomplete.');
    const traceFile = `${prefix}.trace.json`;
    const cpuFile = `${prefix}.cpuprofile`;
    const summaryFile = `${prefix}.diagnostics.json`;
    await writeFile(join(directory, cpuFile), JSON.stringify(cpu));
    const traceBytes = await saveTrace(session, traceInfo.stream, join(directory, traceFile));
    if (traceInfo.dataLossOccurred)
      throw new Error('Chrome reported lost trace events; diagnostics are invalid.');
    const trace = analyzeTrace(
      JSON.parse(await readFile(join(directory, traceFile), 'utf8')) as unknown,
    );
    const profile = analyzeCpuProfile(cpu, trace.window);
    const mapper = await sourceMapper(root, app);
    const hotspots = [];
    for (const hotspot of profile.hotspots) {
      const stack = [];
      for (const frame of hotspot.stack)
        stack.push({ ...frame, original: await mapper.mapFrame(frame) });
      hotspots.push({ ...hotspot, original: await mapper.mapFrame(hotspot.frame), stack });
    }
    const summary = {
      trace,
      cpu: { ...profile, hotspots },
      sourceMaps: mapper.metadata(),
      traceBytes,
      dataLossOccurred: false,
      categories,
      files: { trace: traceFile, cpu: cpuFile, summary: summaryFile },
    };
    await writeFile(join(directory, summaryFile), `${JSON.stringify(summary, null, 2)}\n`);
    return summary;
  }
  const stop = () => (operation ??= Promise.resolve().then(finish));
  try {
    await session.send('Tracing.start', {
      categories: categories.join(','),
      options: 'record-until-full',
      transferMode: 'ReturnAsStream',
    });
    tracing = true;
    await session.send('Profiler.enable');
    await session.send('Profiler.setSamplingInterval', { interval: 1000 });
    await session.send('Profiler.start');
    profiling = true;
  } catch (error) {
    try {
      await stop();
    } catch (cleanup) {
      throw new AggregateError([error, cleanup], 'Diagnostic startup and cleanup failed.');
    }
    throw error;
  }
  return { stop };
}
