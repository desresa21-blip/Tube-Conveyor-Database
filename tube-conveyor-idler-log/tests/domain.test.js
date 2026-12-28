import { test, assertEqual, assertDeepEqual, assertTrue } from './assert.js';
import {
  daysBetween,
  recomputePositionLifecycles,
  computeServiceLifeStats,
  computeMonthlyTrend,
  computePareto,
  computeGalleryHeatmap,
  validateReplacementInput,
  buildCsvExport
} from '../src/domain.js';

test('recomputePositionLifecycles attributes life_days to removed roller (prev_size/prev_cond)', () => {
  const input = [
    { id: 1, date: '2026-06-09', created_at: '2026-06-09T08:00:00Z', gallery: 15, pp: 1, idler: 11, size: 'Normal', cond: 'Baru' },
    { id: 2, date: '2026-09-05', created_at: '2026-09-05T08:00:00Z', gallery: 15, pp: 1, idler: 11, size: 'Normal', cond: 'Refurbish' },
    { id: 3, date: '2026-12-08', created_at: '2026-12-08T08:00:00Z', gallery: 15, pp: 1, idler: 11, size: 'Heavy', cond: 'Baru' }
  ];
  const out = recomputePositionLifecycles(input);
  const byId = Object.fromEntries(out.map(r => [r.id, r]));

  assertEqual(byId[1].life_days, null);
  assertEqual(byId[1].prev_size, null);
  assertEqual(byId[2].life_days, 88);
  assertEqual(byId[2].prev_size, 'Normal');
  assertEqual(byId[2].prev_cond, 'Baru');
  assertEqual(byId[3].life_days, 94);
  assertEqual(byId[3].prev_size, 'Normal');
  assertEqual(byId[3].prev_cond, 'Refurbish');

  const stats = computeServiceLifeStats(out);
  assertEqual(stats['Normal|Baru'].avgDays, 88);
  assertEqual(stats['Normal|Baru'].count, 1);
  assertEqual(stats['Normal|Refurbish'].avgDays, 94);
  assertEqual(stats['Heavy|Baru'].count, 0);
});

test('recomputePositionLifecycles handles backdated insert in middle of chain', () => {
  const input = [
    { id: 10, date: '2026-06-01', created_at: '2026-06-01T08:00:00Z', gallery: 5, pp: 2, idler: 4, size: 'Normal', cond: 'Baru' },
    { id: 12, date: '2026-10-01', created_at: '2026-10-01T08:00:00Z', gallery: 5, pp: 2, idler: 4, size: 'Heavy', cond: 'Baru' },
    { id: 11, date: '2026-08-01', created_at: '2026-10-05T08:00:00Z', gallery: 5, pp: 2, idler: 4, size: 'Normal', cond: 'Refurbish' }
  ];
  const out = recomputePositionLifecycles(input);
  const byId = Object.fromEntries(out.map(r => [r.id, r]));

  assertEqual(byId[11].life_days, daysBetween('2026-06-01', '2026-08-01'));
  assertEqual(byId[11].prev_cond, 'Baru');
  assertEqual(byId[12].life_days, daysBetween('2026-08-01', '2026-10-01'));
  assertEqual(byId[12].prev_cond, 'Refurbish');
});

test('computePareto handles empty records and marks 80:20 vital contributors', () => {
  const empty = computePareto([], 'gallery');
  assertDeepEqual(empty, { items: [], total: 0, vitalCount: 0, vitalSharePct: 0 });

  const recs = [
    ...Array.from({ length: 8 }, (_, i) => ({ id: i, gallery: 15, pp: 1, idler: 11, cause: 'Bearing' })),
    { id: 90, gallery: 84, pp: 2, idler: 4, cause: 'Seal' },
    { id: 91, gallery: 120, pp: 3, idler: 1, cause: 'Shell' }
  ];
  const pareto = computePareto(recs, 'gallery');
  assertEqual(pareto.total, 10);
  assertEqual(pareto.vitalCount, 1);
  assertEqual(pareto.vitalSharePct, 80);
  assertEqual(pareto.items[0].key, 'G 15');
  assertEqual(pareto.items[0].isVital, true);
  assertEqual(pareto.items[1].isVital, false);
});

test('computeMonthlyTrend returns 6 monthly buckets split by Baru and Refurbish', () => {
  const recs = [
    { date: '2026-11-10', size: 'Normal', cond: 'Baru' },
    { date: '2026-12-01', size: 'Normal', cond: 'Refurbish' },
    { date: '2026-12-10', size: 'Heavy', cond: 'Baru' }
  ];
  const trend = computeMonthlyTrend(recs, '2026-12-16', 6);
  assertEqual(trend.length, 6);
  assertEqual(trend[5].month, '2026-12');
  assertEqual(trend[5].baru, 1);
  assertEqual(trend[5].refurbish, 1);
  assertEqual(trend[4].baru, 1);
});

test('computeGalleryHeatmap evaluates period filtering, same-idler >=2, gallery >=3, and findings', () => {
  const recs = [
    { date: '2026-12-01', gallery: 15, pp: 1, idler: 11 },
    { date: '2026-11-15', gallery: 15, pp: 1, idler: 11 }, // same idler >=2 -> critical
    { date: '2026-12-05', gallery: 20, pp: 2, idler: 1 },
    { date: '2026-01-01', gallery: 30, pp: 1, idler: 1 }   // outside 90d
  ];
  const findings = [
    { status: 'Open', gallery: 40, pp: 3, idler: 4, priority: 'Pantau', date: '2026-12-10' },
    { status: 'Open', gallery: 50, pp: 4, idler: 9, priority: 'Segera Ganti', date: '2026-12-10' }
  ];
  const res = computeGalleryHeatmap(recs, findings, {
    periodDays: 90,
    metric: 'combined',
    referenceDate: '2026-12-16'
  });
  assertEqual(res.cells.length, 249);
  const byG = Object.fromEntries(res.cells.map(c => [c.gallery, c]));
  assertEqual(byG[15].status, 'critical');
  assertEqual(byG[20].status, 'moderate');
  assertEqual(byG[30].status, 'ok');
  assertEqual(byG[40].status, 'warn');
  assertEqual(byG[50].status, 'critical');
});

test('validateReplacementInput enforces bounds 1..249, 1..10, 1..12', () => {
  assertEqual(validateReplacementInput({ gallery: 0, pp: 1, idler: 1, size: 'Normal', cond: 'Baru', date: '2026-12-16' }).valid, false);
  assertEqual(validateReplacementInput({ gallery: 250, pp: 1, idler: 1, size: 'Normal', cond: 'Baru', date: '2026-12-16' }).valid, false);
  assertEqual(validateReplacementInput({ gallery: 15, pp: 11, idler: 1, size: 'Normal', cond: 'Baru', date: '2026-12-16' }).valid, false);
  assertEqual(validateReplacementInput({ gallery: 15, pp: 10, idler: 12, size: 'Heavy', cond: 'Refurbish', date: '2026-12-16' }).valid, true);
});

test('buildCsvExport prefixes UTF-8 BOM and escapes commas and quotes', () => {
  const csv = buildCsvExport([
    {
      date: '2026-12-16',
      gallery: 15,
      pp: 1,
      idler: 11,
      size: 'Normal',
      cond: 'Refurbish',
      prev_size: 'Normal',
      prev_cond: 'Baru',
      life_days: 94,
      failure_mode: 'Bearing Macet/Noise',
      old_fate: 'Antrean Refurbish',
      tech: 'Rizal',
      note: 'Macet, bunyi "kasar"',
      stock_discrepancy: false
    }
  ]);
  assertTrue(csv.startsWith('\uFEFF'), 'CSV should start with UTF-8 BOM');
  assertTrue(csv.includes('"Macet, bunyi ""kasar"""'), 'CSV should double-escape quotes and wrap comma text');
});

test('buildCsvExport neutralizes leading spreadsheet formula characters', () => {
  const csv = buildCsvExport([
    {
      date: '2026-12-16',
      gallery: 15,
      pp: 1,
      idler: 11,
      size: 'Normal',
      cond: 'Baru',
      prev_size: null,
      prev_cond: null,
      life_days: null,
      failure_mode: 'Preventive',
      old_fate: 'Scrap',
      tech: 'Rizal',
      note: '=HYPERLINK("http://evil")',
      stock_discrepancy: false
    },
    {
      date: '2026-12-16',
      gallery: 15,
      pp: 1,
      idler: 12,
      size: 'Normal',
      cond: 'Baru',
      prev_size: null,
      prev_cond: null,
      life_days: null,
      failure_mode: 'Preventive',
      old_fate: 'Scrap',
      tech: 'Rizal',
      note: '-2+3',
      stock_discrepancy: false
    }
  ]);
  assertTrue(csv.includes('"\'=HYPERLINK(""http://evil"")"'), 'Leading = must be neutralized with apostrophe');
  assertTrue(csv.includes('"\'-2+3"'), 'Leading - must be neutralized with apostrophe');
});

test('recomputePositionLifecycles breaks same-day ties using created_at consistently', () => {
  const out = recomputePositionLifecycles([
    { id: 'b', date: '2026-12-10', created_at: '2026-12-10T14:00:00Z', gallery: 1, pp: 1, idler: 1, size: 'Heavy', cond: 'Baru' },
    { id: 'a', date: '2026-12-10', created_at: '2026-12-10T08:00:00Z', gallery: 1, pp: 1, idler: 1, size: 'Normal', cond: 'Baru' }
  ]);
  const byId = Object.fromEntries(out.map(r => [r.id, r]));
  assertEqual(byId['a'].life_days, null);
  assertEqual(byId['b'].life_days, 0);
  assertEqual(byId['b'].prev_size, 'Normal');
});
