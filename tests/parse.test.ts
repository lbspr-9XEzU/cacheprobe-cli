import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatDuration, parseCacheControl, parseHttpDate, parseSeconds, parseUrls } from '../src/parse.ts';

test('parseUrls skips blanks and comments', () => {
  const entries = parseUrls('# header\n\nhttps://a.test/x\n  https://b.test/y  \n');
  assert.deepEqual(entries, [
    { line: 3, url: 'https://a.test/x' },
    { line: 4, url: 'https://b.test/y' },
  ]);
});

test('parseCacheControl reads quoted and bare values', () => {
  const directives = parseCacheControl('public, max-age="600", s-maxage=60, stale-while-revalidate=30');
  assert.equal(directives.visibility, 'public');
  assert.equal(directives.maxAge, 600);
  assert.equal(directives.sMaxAge, 60);
  assert.equal(directives.staleWhileRevalidate, 30);
  assert.equal(directives.immutable, false);
});

test('parseCacheControl records restrictive flags', () => {
  const directives = parseCacheControl('private, no-store, no-cache, must-revalidate, immutable');
  assert.equal(directives.visibility, 'private');
  assert.equal(directives.noStore, true);
  assert.equal(directives.noCache, true);
  assert.equal(directives.mustRevalidate, true);
  assert.equal(directives.immutable, true);
});

test('unknown directives are ignored', () => {
  const directives = parseCacheControl('max-age=30, x-vendor-hint=1, surrogate-key="a b"');
  assert.equal(directives.maxAge, 30);
  assert.equal(directives.visibility, null);
  assert.equal(directives.noStore, false);
});

test('invalid header values become null', () => {
  assert.equal(parseSeconds('abc'), null);
  assert.equal(parseSeconds('-5'), null);
  assert.equal(parseSeconds('42'), 42);
  assert.equal(parseHttpDate('not a date'), null);
  assert.equal(parseHttpDate('Wed, 21 Oct 2015 07:28:00 GMT'), Date.UTC(2015, 9, 21, 7, 28, 0));
});

test('formatDuration scales units', () => {
  assert.equal(formatDuration(null), '-');
  assert.equal(formatDuration(45), '45s');
  assert.equal(formatDuration(600), '10m');
  assert.equal(formatDuration(7200), '2h');
  assert.equal(formatDuration(172800), '2d');
});
