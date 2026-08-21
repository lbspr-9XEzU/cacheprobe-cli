import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { formatDuration, parseUrls } from './parse.ts';
import { probe, summarize } from './probe.ts';
import type { CacheReport } from './probe.ts';

export type Options = {
  file: string;
  method: 'HEAD' | 'GET';
  timeoutMs: number;
  concurrency: number;
  json: boolean;
};

export const USAGE = 'usage: cacheprobe <urls.txt> [--method HEAD|GET] [--timeout ms] [--concurrency n] [--json]';

function positiveInt(value: string, flag: string): number {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`invalid value for ${flag}: ${value}`);
  }
  return parsed;
}

export function parseArgs(argv: string[]): Options {
  const options: Options = { file: '', method: 'HEAD', timeoutMs: 8000, concurrency: 4, json: false };
  const positional: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === '--json') {
      options.json = true;
      continue;
    }
    if (token === '--method' || token === '--timeout' || token === '--concurrency') {
      const value = argv[index + 1];
      if (value === undefined) {
        throw new Error(`missing value for ${token}`);
      }
      index += 1;
      if (token === '--method') {
        const method = value.toUpperCase();
        if (method !== 'HEAD' && method !== 'GET') {
          throw new Error(`unsupported method: ${value}`);
        }
        options.method = method;
      } else if (token === '--timeout') {
        options.timeoutMs = positiveInt(value, token);
      } else {
        options.concurrency = positiveInt(value, token);
      }
      continue;
    }
    if (token.startsWith('-')) {
      throw new Error(`unknown flag: ${token}`);
    }
    positional.push(token);
  }
  if (positional.length !== 1) {
    throw new Error('exactly one url list is required');
  }
  options.file = positional[0];
  return options;
}

async function mapLimit<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  const size = Math.min(limit, items.length);
  let cursor = 0;
  const runners: Promise<void>[] = [];
  for (let slot = 0; slot < size; slot += 1) {
    runners.push((async () => {
      while (cursor < items.length) {
        const index = cursor;
        cursor += 1;
        results[index] = await worker(items[index]);
      }
    })());
  }
  await Promise.all(runners);
  return results;
}

function pad(value: string, width: number): string {
  return value.length >= width ? value : value.padEnd(width, ' ');
}

export function render(reports: CacheReport[]): string {
  const lines = [[pad('URL', 34), pad('STATUS', 6), pad('LIFETIME', 8), pad('AGE', 5), pad('LEFT', 6), 'VALIDATOR'].join(' ')];
  for (const report of reports) {
    const validator = report.etag !== null ? 'etag' : report.lastModified !== null ? 'last-modified' : 'none';
    lines.push([
      pad(report.url.slice(0, 34), 34),
      pad(report.status === null ? 'ERR' : String(report.status), 6),
      pad(formatDuration(report.freshnessLifetime), 8),
      pad(formatDuration(report.ageSeconds), 5),
      pad(formatDuration(report.remainingSeconds), 6),
      validator,
    ].join(' '));
  }
  const counts = summarize(reports);
  lines.push(`${reports.length} urls: ${counts.fresh} fresh, ${counts.stale} stale, ${counts.revalidate} revalidate, ${counts.unavailable} unavailable`);
  return lines.join('\n');
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function main(argv: string[]): Promise<number> {
  let options: Options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`${describe(error)}\n${USAGE}\n`);
    return 2;
  }
  let text: string;
  try {
    text = await readFile(options.file, 'utf8');
  } catch (error) {
    process.stderr.write(`cannot read ${options.file}: ${describe(error)}\n`);
    return 2;
  }
  const entries = parseUrls(text);
  if (entries.length === 0) {
    process.stderr.write('no urls found in the list\n');
    return 2;
  }
  const reports = await mapLimit(entries, options.concurrency, (entry) => probe(entry.url, options));
  if (options.json) {
    process.stdout.write(`${JSON.stringify(reports, null, 2)}\n`);
  } else {
    process.stdout.write(`${render(reports)}\n`);
  }
  return reports.every((report) => report.error === null) ? 0 : 1;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
