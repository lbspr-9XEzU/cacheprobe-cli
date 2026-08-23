import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { analyze, hasValidator, probe, summarize } from '../src/probe.ts';

const NOW = Date.UTC(2024, 4, 1, 12, 0, 0);

test('analyze computes remaining freshness', () => {
  const report = analyze('https://a.test/app.js', {
    'cache-control': 'public, max-age=600',
    age: '120',
    etag: '"v3"',
  }, NOW);
  assert.equal(report.verdict, 'fresh');
  assert.equal(report.freshnessLifetime, 600);
  assert.equal(report.ageSeconds, 120);
  assert.equal(report.remainingSeconds, 480);
  assert.equal(hasValidator(report), true);
});

test('analyze flags stale and revalidate responses', () => {
  const stale = analyze('https://a.test/old.css', { 'cache-control': 'max-age=60', age: '90' }, NOW);
  assert.equal(stale.verdict, 'stale');
  assert.equal(stale.remainingSeconds, 0);
  const blocked = analyze('https://a.test/secret.json', { 'cache-control': 'no-store, max-age=600' }, NOW);
  assert.equal(blocked.verdict, 'revalidate');
  assert.equal(hasValidator(blocked), false);
});

test('analyze uses the Date header for apparent age', () => {
  const date = new Date(NOW - 300000).toUTCString();
  const report = analyze('https://a.test/late.js', { 'cache-control': 'max-age=600', date }, NOW);
  assert.equal(report.ageSeconds, 300);
  assert.equal(report.remainingSeconds, 300);
});

test('probe reads headers from a live response', async () => {
  const server = createServer((_request, response) => {
    response.writeHead(200, { 'cache-control': 'max-age=60', etag: '"abc"', age: '10' });
    response.end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (address === null || typeof address === 'string') {
    throw new Error('expected a tcp address');
  }
  try {
    const report = await probe(`http://127.0.0.1:${address.port}/asset.css`, { method: 'HEAD', timeoutMs: 2000 });
    assert.equal(report.status, 200);
    assert.equal(report.verdict, 'fresh');
    assert.equal(report.remainingSeconds, 50);
    assert.equal(report.etag, '"abc"');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('summarize counts verdicts', () => {
  const reports = [
    analyze('https://a.test/1', { 'cache-control': 'max-age=60' }, NOW),
    analyze('https://a.test/2', { 'cache-control': 'no-cache' }, NOW),
  ];
  assert.deepEqual(summarize(reports), { fresh: 1, stale: 0, revalidate: 1, unavailable: 0 });
});
