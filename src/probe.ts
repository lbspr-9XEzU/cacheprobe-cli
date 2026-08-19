import { parseCacheControl, parseHttpDate, parseSeconds } from './parse.ts';
import type { CacheDirectives } from './parse.ts';

export type HeaderBag = Record<string, string>;

export type CacheVerdict = 'fresh' | 'stale' | 'revalidate' | 'unavailable';

export type CacheReport = {
  url: string;
  status: number | null;
  verdict: CacheVerdict;
  directives: CacheDirectives;
  ageSeconds: number;
  freshnessLifetime: number;
  remainingSeconds: number;
  etag: string | null;
  lastModified: string | null;
  error: string | null;
};

export type ProbeOptions = {
  method: 'HEAD' | 'GET';
  timeoutMs: number;
  now?: number;
};

export function unavailable(url: string, error: string): CacheReport {
  return {
    url,
    status: null,
    verdict: 'unavailable',
    directives: parseCacheControl(null),
    ageSeconds: 0,
    freshnessLifetime: 0,
    remainingSeconds: 0,
    etag: null,
    lastModified: null,
    error,
  };
}

export function analyze(url: string, headers: HeaderBag, now: number): CacheReport {
  const directives = parseCacheControl(headers['cache-control']);
  const ageHeader = parseSeconds(headers['age']) ?? 0;
  const dateHeader = parseHttpDate(headers['date']);
  const apparentAge = dateHeader === null ? 0 : Math.max(0, Math.floor((now - dateHeader) / 1000));
  const ageSeconds = Math.max(ageHeader, apparentAge);
  const lifetime = directives.sMaxAge ?? directives.maxAge ?? 0;
  const remainingSeconds = Math.max(0, lifetime - ageSeconds);
  let verdict: CacheVerdict = 'revalidate';
  if (!directives.noStore && !directives.noCache && lifetime > 0) {
    verdict = ageSeconds < lifetime ? 'fresh' : 'stale';
  }
  return {
    url,
    status: null,
    verdict,
    directives,
    ageSeconds,
    freshnessLifetime: lifetime,
    remainingSeconds,
    etag: headers['etag'] ?? null,
    lastModified: headers['last-modified'] ?? null,
    error: null,
  };
}

export async function probe(url: string, options: ProbeOptions): Promise<CacheReport> {
  const now = options.now ?? Date.now();
  try {
    const response = await fetch(url, {
      method: options.method,
      redirect: 'follow',
      signal: AbortSignal.timeout(options.timeoutMs),
    });
    const headers: HeaderBag = {};
    response.headers.forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });
    const report = analyze(url, headers, now);
    return { ...report, status: response.status };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return unavailable(url, message);
  }
}

export function hasValidator(report: CacheReport): boolean {
  return report.etag !== null || report.lastModified !== null;
}

export function summarize(reports: CacheReport[]): Record<CacheVerdict, number> {
  const counts: Record<CacheVerdict, number> = { fresh: 0, stale: 0, revalidate: 0, unavailable: 0 };
  for (const report of reports) {
    counts[report.verdict] += 1;
  }
  return counts;
}
