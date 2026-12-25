import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/server/app.ts';
import {
  parseHistoryWindowDays,
  parsePaginationParams,
} from '../src/server/routes/commerce/scalableReadRoutes.ts';
import { resolveDateRangeBounds } from '../src/components/shared/DateRangeFilter.tsx';

test('parsePaginationParams safely defaults and clamps page, limit, and offset', () => {
  assert.deepEqual(parsePaginationParams({}), { page: 1, limit: 50, offset: 0 });
  assert.deepEqual(parsePaginationParams({ page: '3', limit: '25' }), {
    page: 3,
    limit: 25,
    offset: 50,
  });
  assert.deepEqual(parsePaginationParams({ page: '-5', limit: '9999' }), {
    page: 1,
    limit: 200,
    offset: 0,
  });
});

test('parseHistoryWindowDays preserves omitted window and clamps valid day ranges', () => {
  assert.equal(parseHistoryWindowDays(undefined), null);
  assert.equal(parseHistoryWindowDays(''), null);
  assert.equal(parseHistoryWindowDays('0'), null);
  assert.equal(parseHistoryWindowDays('2'), 7);
  assert.equal(parseHistoryWindowDays('90'), 90);
  assert.equal(parseHistoryWindowDays('99999'), 3650);
});

test('Scalable read endpoints fail closed (401 or 503 when DB unconfigured) and health probe responds', async () => {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const [healthRes, salesRes, mobRes, repRes] = await Promise.all([
      fetch(`${baseUrl}/api/v1/health`),
      fetch(`${baseUrl}/api/v1/sales/paginated`),
      fetch(`${baseUrl}/api/v1/mobile-units/paginated`),
      fetch(`${baseUrl}/api/v1/reports/summary`),
    ]);
    assert.ok([200, 503].includes(healthRes.status));
    assert.ok([401, 503].includes(salesRes.status));
    assert.ok([401, 503].includes(mobRes.status));
    assert.ok([401, 503].includes(repRes.status));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('resolveDateRangeBounds converts DateRangeValue presets and custom ranges cleanly', () => {
  assert.deepEqual(resolveDateRangeBounds({ preset: 'all' }), {});
  assert.deepEqual(
    resolveDateRangeBounds({ preset: 'custom', startDate: '2026-12-01', endDate: '2026-12-04' }),
    { dateFrom: '2026-12-01', dateTo: '2026-12-04' }
  );
  const todayBounds = resolveDateRangeBounds({ preset: 'today' });
  assert.ok(todayBounds.dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(todayBounds.dateFrom));
  assert.equal(todayBounds.dateFrom, todayBounds.dateTo);
});
