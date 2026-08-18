export type UrlEntry = {
  line: number;
  url: string;
};

export type CacheDirectives = {
  maxAge: number | null; sMaxAge: number | null; staleWhileRevalidate: number | null;
  noStore: boolean; noCache: boolean; mustRevalidate: boolean; immutable: boolean;
  visibility: 'public' | 'private' | null;
};

const DIRECTIVE_PATTERN = /^([a-z][a-z0-9-]*)(?:=(?:"([^"]*)"|([^,;]*)))?$/;

export const EMPTY_DIRECTIVES: CacheDirectives = {
  maxAge: null, sMaxAge: null, staleWhileRevalidate: null,
  noStore: false, noCache: false, mustRevalidate: false,
  immutable: false, visibility: null,
};

export function parseUrls(text: string): UrlEntry[] {
  const entries: UrlEntry[] = [];
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const candidate = lines[index].trim();
    if (candidate.length === 0 || candidate.startsWith('#')) {
      continue;
    }
    entries.push({ line: index + 1, url: candidate });
  }
  return entries;
}

function toSeconds(raw: string | null): number | null {
  if (raw === null) {
    return null;
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }
  return parsed;
}

export function parseCacheControl(value: string | null | undefined): CacheDirectives {
  const directives: CacheDirectives = { ...EMPTY_DIRECTIVES };
  if (!value) {
    return directives;
  }
  for (const chunk of value.split(',')) {
    const match = DIRECTIVE_PATTERN.exec(chunk.trim().toLowerCase());
    if (match === null) {
      continue;
    }
    const name = match[1];
    const argument = match[2] ?? match[3] ?? null;
    if (name === 'max-age') {
      directives.maxAge = toSeconds(argument);
    } else if (name === 's-maxage') {
      directives.sMaxAge = toSeconds(argument);
    } else if (name === 'stale-while-revalidate') {
      directives.staleWhileRevalidate = toSeconds(argument);
    } else if (name === 'no-store') {
      directives.noStore = true;
    } else if (name === 'no-cache') {
      directives.noCache = true;
    } else if (name === 'must-revalidate') {
      directives.mustRevalidate = true;
    } else if (name === 'immutable') {
      directives.immutable = true;
    } else if (name === 'public' || name === 'private') {
      directives.visibility = name;
    }
  }
  return directives;
}

export function parseSeconds(value: string | null | undefined): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const parsed = Number.parseInt(value.trim(), 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }
  return parsed;
}

export function parseHttpDate(value: string | null | undefined): number | null {
  if (!value) {
    return null;
  }
  const stamp = Date.parse(value);
  return Number.isFinite(stamp) ? stamp : null;
}

export function formatDuration(seconds: number | null): string {
  if (seconds === null) {
    return '-';
  }
  if (seconds < 60) {
    return `${seconds}s`;
  }
  if (seconds < 3600) {
    return `${Math.round(seconds / 60)}m`;
  }
  if (seconds < 86400) {
    return `${Math.round(seconds / 3600)}h`;
  }
  return `${Math.round(seconds / 86400)}d`;
}
