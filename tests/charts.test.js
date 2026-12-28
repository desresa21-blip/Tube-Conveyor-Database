import { test, assertEqual, assertTrue } from './assert.js';
import { renderFig41Svg, renderTrendChartSvg, renderParetoChartSvg } from '../src/svg-fig41.js';

test('renderFig41Svg renders 12 clickable idlers, orientation labels, and invokes callback', () => {
  const host = document.createElement('div');
  let tapped = null;

  renderFig41Svg(host, {
    gallery: 15,
    pp: 1,
    selectedIdler: 11,
    recordsForPlate: [],
    findingsForPlate: [],
    leftLabel: 'Sisi Barat',
    rightLabel: 'Sisi Timur',
    referenceDate: '2026-12-16',
    onSelectIdler: (num) => { tapped = num; }
  });

  const idlers = host.querySelectorAll('[data-idler]');
  assertEqual(idlers.length, 12);
  assertTrue(host.textContent.includes('Sisi Barat'), 'Must show left compass label');
  assertTrue(host.textContent.includes('Sisi Timur'), 'Must show right compass label');

  const idler4 = host.querySelector('[data-idler="4"]');
  idler4.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  assertEqual(tapped, 4);
});

test('renderParetoChartSvg renders clean empty state and 80% line when populated', () => {
  const host = document.createElement('div');
  renderParetoChartSvg(host, { items: [], total: 0, vitalCount: 0, vitalSharePct: 0 });
  assertTrue(host.textContent.toLowerCase().includes('belum ada data'), 'Empty pareto renders clean placeholder');

  renderParetoChartSvg(host, {
    items: [
      { key: 'G 15', count: 6, cumPct: 75, isVital: true },
      { key: 'G 84', count: 2, cumPct: 100, isVital: true }
    ],
    total: 8,
    vitalCount: 2,
    vitalSharePct: 100
  });
  assertTrue(host.textContent.includes('80%'), 'Populated pareto shows 80% threshold');
  assertEqual(host.querySelectorAll('rect[data-pareto-bar]').length, 2);
});

test('renderTrendChartSvg renders bars for monthly buckets', () => {
  const host = document.createElement('div');
  renderTrendChartSvg(host, [
    { month: '2026-11', label: 'Nov', baru: 2, refurbish: 1 },
    { month: '2026-12', label: 'Des', baru: 1, refurbish: 2 }
  ]);
  assertTrue(host.textContent.includes('Nov'));
  assertTrue(host.textContent.includes('Des'));
});

test('renderFig41Svg breaks same-day ties using created_at so latest roller age/status is accurate', () => {
  const host = document.createElement('div');
  renderFig41Svg(host, {
    gallery: 15,
    pp: 1,
    selectedIdler: 1,
    recordsForPlate: [
      { id: 'old', date: '2026-12-16', created_at: '2026-12-16T08:00:00Z', idler: 5, size: 'Normal', cond: 'Baru' },
      { id: 'new', date: '2026-12-16', created_at: '2026-12-16T15:00:00Z', idler: 5, size: 'Heavy', cond: 'Refurbish' }
    ],
    findingsForPlate: [],
    referenceDate: '2026-12-16'
  });
  const idler5 = host.querySelector('[data-idler="5"]');
  assertTrue(idler5.classList.contains('idler-fresh'), 'Idler 5 replaced today should have idler-fresh class');
});

import { createAdminView } from '../src/ui-admin.js';

test('history search input #hist-q stays mounted (does not lose focus) while typing filter query', () => {
  const host = document.createElement('div');
  const state = {
    records: [
      { id: '1', date: '2026-12-10', gallery: 15, pp: 1, idler: 11, size: 'Normal', cond: 'Baru', life_days: null, prev_size: null, prev_cond: null, failure_mode: 'Bearing Macet/Noise', old_fate: 'Scrap', tech: 'Rizal', note: 'uji' },
      { id: '2', date: '2026-12-09', gallery: 84, pp: 2, idler: 4, size: 'Heavy', cond: 'Refurbish', life_days: 100, prev_size: 'Heavy', prev_cond: 'Baru', failure_mode: 'Seal Bocor', old_fate: 'Scrap', tech: 'Andi', note: 'bocor' }
    ],
    findings: [],
    stock: { 'Normal|Baru': 5, 'Normal|Refurbish': 5, 'Heavy|Baru': 5, 'Heavy|Refurbish': 5 },
    stockMin: { 'Normal|Baru': 4, 'Normal|Refurbish': 4, 'Heavy|Baru': 4, 'Heavy|Refurbish': 4 },
    refurbQueue: { Normal: 0, Heavy: 0 },
    stockLogs: [],
    settings: { total_galleries: 249, total_pps: 10, left_label: 'Sisi Barat', right_label: 'Sisi Timur' },
    users: []
  };

  const admin = createAdminView({
    container: host,
    getState: () => state,
    getUser: () => ({ full_name: 'Admin' }),
    api: {},
    storage: { loadGasUrl: () => '' },
    openConfirm: () => {},
    onStateUpdated: () => {},
    onJumpToTechReplace: () => {},
    onOpenEditModal: () => {}
  });
  admin.switchTab('history');

  const inputEl = host.querySelector('#hist-q');
  assertTrue(Boolean(inputEl), 'History search input should exist');
  inputEl.value = '84';
  inputEl.dispatchEvent(new Event('input', { bubbles: true }));

  assertTrue(host.querySelector('#hist-q') === inputEl, '#hist-q element must remain the same DOM node on input');
  assertEqual(host.querySelector('#hist-count').textContent, '1');
});
