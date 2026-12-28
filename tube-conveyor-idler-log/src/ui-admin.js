import { TOTAL_GALLERIES, TOTAL_PPS, HEX_SLOTS, STOCK_CATEGORIES } from './config.js';
import {
  daysBetween,
  computeServiceLifeStats,
  computeMonthlyTrend,
  computePareto,
  computeGalleryHeatmap,
  buildCsvExport,
  sortRecordsDesc,
  getLatestForPosition
} from './domain.js';
import { renderTrendChartSvg, renderParetoChartSvg } from './svg-fig41.js';

function esc(str) {
  return String(str || '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

function localToday() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createAdminView({ container, getState, getUser, api, storage, openConfirm, onStateUpdated, onJumpToTechReplace, onOpenEditModal }) {
  const ui = {
    tab: 'helicopter',
    paretoDim: 'gallery',
    inspectGallery: 15,
    inspectPP: 1,
    heatmapMetric: 'combined',
    heatmapPeriod: 90,
    heatmapRange: 'all',
    heatmapSelectedGallery: 15,
    filterSearch: '',
    filterPP: '',
    filterSize: '',
    filterCond: '',
    toastMsg: '',
    toastKind: 'ok'
  };

  function showMsg(msg, kind = 'ok') {
    ui.toastMsg = msg;
    ui.toastKind = kind;
    render();
  }

  function render() {
    const state = getState();
    if (!state) return;

    const tabs = [
      ['helicopter', 'Helicopter View (Pareto 80:20)'],
      ['dash', 'Matriks Plate & Umur'],
      ['heatmap', 'Heatmap 249 Gallery'],
      ['backlog', 'Backlog Temuan'],
      ['history', 'Riwayat & Edit'],
      ['stock', 'Stok & Refurbish'],
      ['settings', 'Akun & Drive']
    ];

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <div class="tab-bar">
          ${tabs.map(([id, label]) => `
            <button type="button" class="tab-btn ${ui.tab === id ? 'active' : ''}" data-adm-tab="${id}">${label}</button>
          `).join('')}
        </div>
        ${ui.toastMsg ? `<div class="alert-bar ${ui.toastKind === 'danger' ? 'alert-danger' : 'alert-ok'}">${esc(ui.toastMsg)}</div>` : ''}
        <div id="adm-body"></div>
      </div>
    `;

    const body = container.querySelector('#adm-body');
    if (ui.tab === 'helicopter') renderHelicopter(body, state);
    else if (ui.tab === 'dash') renderMatrixAndAge(body, state);
    else if (ui.tab === 'heatmap') renderHeatmapTab(body, state);
    else if (ui.tab === 'backlog') renderBacklogTab(body, state);
    else if (ui.tab === 'history') renderHistoryTab(body, state);
    else if (ui.tab === 'stock') renderStockTab(body, state);
    else if (ui.tab === 'settings') renderSettingsTab(body, state);

    container.querySelectorAll('[data-adm-tab]').forEach(el => {
      el.addEventListener('click', () => {
        ui.tab = el.getAttribute('data-adm-tab');
        ui.toastMsg = '';
        render();
      });
    });
  }

  function renderHelicopter(body, state) {
    const records = state.records || [];
    const findings = (state.findings || []).filter(f => f.status === 'Open');
    const today = localToday();
    const lifeStats = computeServiceLifeStats(records);
    const withLife = records.filter(r => r.life_days !== null && r.life_days !== undefined);
    const avgLife = withLife.length ? Math.round(withLife.reduce((s, r) => s + Number(r.life_days), 0) / withLife.length) : 0;

    const baruCount = records.filter(r => r.cond === 'Baru').length;
    const refurbCount = records.length - baruCount;
    const totalStock = Object.values(state.stock || {}).reduce((s, v) => s + Number(v || 0), 0);

    const pareto = computePareto(records, ui.paretoDim);
    const trend = computeMonthlyTrend(records, today, 6);
    const vitalList = pareto.items.filter(i => i.isVital).map(i => `<strong>${esc(i.key)}</strong> (${i.count}x)`).join(', ');

    body.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <div class="kpi-grid">
          <div class="card">
            <div class="muted text-xs">Total Penggantian</div>
            <div class="kpi-val tabular">${records.length}</div>
            <div class="muted text-xs">Baru: ${baruCount} · Refurbish: ${refurbCount}</div>
          </div>
          <div class="card">
            <div class="muted text-xs">Rata-rata Umur Pakai</div>
            <div class="kpi-val tabular">${avgLife} hari</div>
            <div class="text-xs" style="color:var(--success);">Baru: ${lifeStats['Normal|Baru'].avgDays || 0}h · Refurb: ${lifeStats['Normal|Refurbish'].avgDays || 0}h</div>
          </div>
          <div class="card">
            <div class="muted text-xs">Kontributor Vital (Pareto 80%)</div>
            <div class="kpi-val tabular" style="color:var(--primary);">${pareto.vitalCount} dari ${pareto.items.length}</div>
            <div class="muted text-xs">Menyumbang ${pareto.vitalSharePct}% penggantian</div>
          </div>
          <div class="card">
            <div class="muted text-xs">Temuan Aktif / Stok Total</div>
            <div class="kpi-val tabular">${findings.length} / ${totalStock}</div>
            <div class="text-xs" style="color:var(--warning);">${findings.filter(f => f.priority === 'Segera Ganti').length} prioritas segera ganti</div>
          </div>
        </div>

        <div class="grid-2">
          <div class="card form-stack">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div>
                <h3 style="margin:0;font-size:0.98rem;">Tren Penggantian Bulanan</h3>
                <div class="muted text-xs">Roller Baru (Biru) vs Refurbish (Kuning)</div>
              </div>
            </div>
            <div id="heli-trend-host" style="overflow-x:auto;"></div>
          </div>

          <div class="card form-stack">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div>
                <h3 style="margin:0;font-size:0.98rem;">Diagram Pareto 80:20</h3>
                <div class="muted text-xs">20% penyumbang utama ~80% masalah</div>
              </div>
              <select id="adm-pareto-dim" class="select" style="width:auto;min-height:38px;font-size:0.82rem;">
                <option value="gallery" ${ui.paretoDim === 'gallery' ? 'selected' : ''}>Per Gallery (G 1–249)</option>
                <option value="idler" ${ui.paretoDim === 'idler' ? 'selected' : ''}>Per Posisi Idler (1–12)</option>
                <option value="cause" ${ui.paretoDim === 'cause' ? 'selected' : ''}>Per Penyebab Kerusakan</option>
              </select>
            </div>
            <div id="heli-pareto-host" style="overflow-x:auto;"></div>
            <div class="subcard text-xs">
              ${pareto.items.length
                ? `<strong>Insight 80:20:</strong> ${vitalList} menyumbang <strong>${pareto.vitalSharePct}%</strong> dari total ${pareto.total} penggantian.`
                : 'Belum ada data penggantian untuk dihitung.'}
            </div>
          </div>
        </div>
      </div>
    `;

    renderTrendChartSvg(body.querySelector('#heli-trend-host'), trend);
    renderParetoChartSvg(body.querySelector('#heli-pareto-host'), pareto);

    body.querySelector('#adm-pareto-dim').addEventListener('change', (e) => {
      ui.paretoDim = e.target.value;
      render();
    });
  }

  function renderMatrixAndAge(body, state) {
    const records = state.records || [];
    const findings = (state.findings || []).filter(f => f.status === 'Open');
    const today = localToday();
    const lifeStats = computeServiceLifeStats(records);
    const maxAvg = Math.max(100, ...Object.values(lifeStats).map(v => v.avgDays));

    const lowCats = STOCK_CATEGORIES.filter(k => Number(state.stock[k] || 0) <= Number((state.stockMin && state.stockMin[k]) || 4));
    const lowAlert = lowCats.length
      ? `<div class="alert-bar alert-warn">
          <span>Peringatan Stok Menipis: ${lowCats.map(k => `${k.replace('|', ' ')} (${state.stock[k]} pcs)`).join(', ')}</span>
          <button type="button" class="btn btn-sm btn-primary" data-jump-stock>Kelola Stok</button>
        </div>`
      : '';

    const causeMap = new Map();
    for (const r of records) {
      const c = r.failure_mode || 'Lainnya';
      causeMap.set(c, (causeMap.get(c) || 0) + 1);
    }
    const causes = Array.from(causeMap.entries()).sort((a, b) => b[1] - a[1]);

    const gOpts = Array.from({ length: TOTAL_GALLERIES }, (_, i) => {
      const g = i + 1;
      return `<option value="${g}" ${g === ui.inspectGallery ? 'selected' : ''}>Gallery ${g} (G ${g})</option>`;
    }).join('');

    const ppTabs = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(p => {
      const cnt = records.filter(r => r.gallery === ui.inspectGallery && r.pp === p).length;
      return `
        <button type="button" class="pp-btn ${ui.inspectPP === p ? 'active' : ''}" data-mat-pp="${p}">
          <div>PP ${p}</div>
          <div class="text-xs" style="opacity:0.8;font-weight:500;">${cnt} log</div>
        </button>
      `;
    }).join('');

    const matrixCards = HEX_SLOTS.map(slot => {
      const latest = getLatestForPosition(records, ui.inspectGallery, ui.inspectPP, slot.num);
      const openF = findings.find(f => f.gallery === ui.inspectGallery && f.pp === ui.inspectPP && f.idler === slot.num) || null;
      const age = latest ? daysBetween(latest.date, today) : null;

      return `
        <div class="subcard" style="${openF ? 'border-color:var(--warning);' : ''}">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong>Idler ${slot.num}</strong>
            <span class="muted text-xs">${slot.strand}</span>
          </div>
          ${openF ? `<div class="text-xs fw-bold" style="color:var(--danger);margin-top:4px;">${esc(openF.symptom)}</div>` : ''}
          ${latest ? `
            <div class="text-sm fw-bold" style="margin-top:4px;">${esc(latest.date)}</div>
            <div class="muted text-xs">${esc(latest.size)} · ${esc(latest.cond)}</div>
            <div class="text-xs fw-bold" style="color:${age > 150 ? 'var(--warning)' : 'var(--success)'};margin-top:2px;">${age} hari terpasang</div>
          ` : `<div class="muted text-xs" style="margin-top:6px;">Belum ada data</div>`}
        </div>
      `;
    }).join('');

    body.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        ${lowAlert}
        <div class="grid-3">
          <div class="card form-stack">
            <div>
              <h3 style="margin:0;font-size:0.98rem;">Ringkasan Umur Pakai</h3>
              <div class="muted text-xs">Dihitung dari roller lama yang dilepas (prev_size / prev_cond)</div>
            </div>
            ${STOCK_CATEGORIES.map(cat => {
              const st = lifeStats[cat];
              const pct = Math.round((st.avgDays / maxAvg) * 100);
              return `
                <div>
                  <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:4px;">
                    <span>${cat.replace('|', ' · ')} (${st.count} sampel)</span>
                    <strong>${st.avgDays} hari</strong>
                  </div>
                  <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
                </div>
              `;
            }).join('')}
            <div style="border-top:1px solid var(--border);padding-top:10px;">
              <strong class="text-xs">Penyebab Kerusakan</strong>
              ${causes.map(([c, n]) => `
                <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-top:4px;">
                  <span class="muted">${esc(c)}</span><strong>${n}x</strong>
                </div>
              `).join('') || '<div class="muted text-xs">Belum ada data</div>'}
            </div>
          </div>

          <div class="card form-stack">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div>
                <h3 style="margin:0;font-size:0.98rem;">Status Terakhir Diganti per Gallery</h3>
                <div class="muted text-xs">Inspeksi kondisi 12 idler pada tiap Gallery &amp; Partition Plate</div>
              </div>
              <select id="adm-mat-gallery" class="select" style="width:auto;min-height:38px;">${gOpts}</select>
            </div>
            <div class="pp-grid">${ppTabs}</div>
            <div class="matrix-grid">${matrixCards}</div>
          </div>
        </div>
      </div>
    `;

    const jumpStockBtn = body.querySelector('[data-jump-stock]');
    if (jumpStockBtn) jumpStockBtn.addEventListener('click', () => { ui.tab = 'stock'; render(); });
    body.querySelector('#adm-mat-gallery').addEventListener('change', (e) => { ui.inspectGallery = Number(e.target.value); render(); });
    body.querySelectorAll('[data-mat-pp]').forEach(el => {
      el.addEventListener('click', () => { ui.inspectPP = Number(el.getAttribute('data-mat-pp')); render(); });
    });
  }

  function renderHeatmapTab(body, state) {
    const today = localToday();
    const res = computeGalleryHeatmap(state.records || [], state.findings || [], {
      periodDays: ui.heatmapPeriod === 'all' ? 'all' : Number(ui.heatmapPeriod),
      metric: ui.heatmapMetric,
      referenceDate: today
    });

    let start = 1;
    let end = TOTAL_GALLERIES;
    if (ui.heatmapRange === '1-100') { start = 1; end = 100; }
    else if (ui.heatmapRange === '101-200') { start = 101; end = 200; }
    else if (ui.heatmapRange === '201-249') { start = 201; end = 249; }

    const cellsHtml = res.cells
      .filter(c => c.gallery >= start && c.gallery <= end)
      .filter(c => ui.heatmapRange !== 'issues' || c.status !== 'ok')
      .map(c => `
        <button type="button" class="heat-cell heat-${c.status} ${ui.heatmapSelectedGallery === c.gallery ? 'heat-selected' : ''}" data-heat-g="${c.gallery}" title="Gallery ${c.gallery}">
          ${c.gallery}
        </button>
      `).join('') || '<div class="empty-state">Tidak ada gallery bermasalah pada filter ini.</div>';

    const selG = ui.heatmapSelectedGallery;
    const selCell = res.cells.find(c => c.gallery === selG) || res.cells[0];
    const selReps = sortRecordsDesc((state.records || []).filter(r => r.gallery === selG));
    const selFindings = (state.findings || []).filter(f => f.status === 'Open' && f.gallery === selG);

    body.innerHTML = `
      <div class="card form-stack">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div>
            <h3 style="margin:0;font-size:1rem;">Heatmap Kondisi 249 Gallery (Output)</h3>
            <div class="muted text-xs">Ketuk nomor Gallery untuk melihat rincian kondisi &amp; riwayatnya</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <select id="hm-period" class="select" style="width:auto;min-height:38px;">
              <option value="30" ${String(ui.heatmapPeriod) === '30' ? 'selected' : ''}>30 Hari</option>
              <option value="90" ${String(ui.heatmapPeriod) === '90' ? 'selected' : ''}>90 Hari</option>
              <option value="365" ${String(ui.heatmapPeriod) === '365' ? 'selected' : ''}>365 Hari</option>
              <option value="all" ${String(ui.heatmapPeriod) === 'all' ? 'selected' : ''}>Semua Waktu</option>
            </select>
            <select id="hm-metric" class="select" style="width:auto;min-height:38px;">
              <option value="combined" ${ui.heatmapMetric === 'combined' ? 'selected' : ''}>Gabungan</option>
              <option value="findings" ${ui.heatmapMetric === 'findings' ? 'selected' : ''}>Temuan Aktif</option>
              <option value="frequency" ${ui.heatmapMetric === 'frequency' ? 'selected' : ''}>Frekuensi Ganti</option>
            </select>
            <select id="hm-range" class="select" style="width:auto;min-height:38px;">
              <option value="all" ${ui.heatmapRange === 'all' ? 'selected' : ''}>Semua (G 1–249)</option>
              <option value="1-100" ${ui.heatmapRange === '1-100' ? 'selected' : ''}>G 1–100</option>
              <option value="101-200" ${ui.heatmapRange === '101-200' ? 'selected' : ''}>G 101–200</option>
              <option value="201-249" ${ui.heatmapRange === '201-249' ? 'selected' : ''}>G 201–249</option>
              <option value="issues" ${ui.heatmapRange === 'issues' ? 'selected' : ''}>Hanya Bermasalah</option>
            </select>
          </div>
        </div>

        <div class="subcard" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;font-size:0.8rem;">
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <span class="badge badge-ok">Aman: ${res.counts.ok}</span>
            <span class="badge badge-info">Pernah Ganti: ${res.counts.moderate}</span>
            <span class="badge badge-warn">Pantau: ${res.counts.warn}</span>
            <span class="badge badge-danger">Kritis / Hotspot: ${res.counts.critical}</span>
          </div>
          <span class="muted text-xs">Merah: Temuan Segera Ganti / &ge;3x se-Gallery / &ge;2x di Idler sama</span>
        </div>

        <div class="grid-3">
          <div class="subcard form-stack">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong style="font-size:1rem;">Detail Gallery G ${selG}</strong>
              <span class="badge ${selCell.status === 'critical' ? 'badge-danger' : selCell.status === 'warn' ? 'badge-warn' : selCell.status === 'moderate' ? 'badge-info' : 'badge-ok'}">
                ${selCell.status.toUpperCase()}
              </span>
            </div>
            <div class="seg-2">
              <div class="card" style="padding:10px;">
                <div class="muted text-xs">Penggantian</div>
                <strong style="font-size:1.2rem;">${selCell.repCount}x</strong>
              </div>
              <div class="card" style="padding:10px;">
                <div class="muted text-xs">Temuan Aktif</div>
                <strong style="font-size:1.2rem;">${selCell.openFindingsCount}</strong>
              </div>
            </div>
            ${selFindings.length ? `
              <div>
                <strong class="text-xs" style="color:var(--danger);">Temuan Aktif:</strong>
                ${selFindings.map(f => `<div class="text-xs muted">• PP ${f.pp} · #${f.idler}: ${esc(f.symptom)} (${esc(f.priority)})</div>`).join('')}
              </div>
            ` : ''}
            <div>
              <strong class="text-xs">Riwayat Terakhir di G ${selG}:</strong>
              ${selReps.slice(0, 5).map(r => `<div class="text-xs muted">• ${esc(r.date)} · PP ${r.pp} · #${r.idler} (${esc(r.size)} ${esc(r.cond)})</div>`).join('') || '<div class="text-xs muted">Belum ada penggantian.</div>'}
            </div>
            <button type="button" id="btn-hm-inspect" class="btn btn-primary btn-block">Buka Matriks G ${selG}</button>
          </div>

          <div style="grid-column: span 1;">
            <div class="heatmap-grid">${cellsHtml}</div>
          </div>
        </div>
      </div>
    `;

    body.querySelector('#hm-period').addEventListener('change', (e) => { ui.heatmapPeriod = e.target.value; render(); });
    body.querySelector('#hm-metric').addEventListener('change', (e) => { ui.heatmapMetric = e.target.value; render(); });
    body.querySelector('#hm-range').addEventListener('change', (e) => { ui.heatmapRange = e.target.value; render(); });
    body.querySelectorAll('[data-heat-g]').forEach(el => {
      el.addEventListener('click', () => { ui.heatmapSelectedGallery = Number(el.getAttribute('data-heat-g')); render(); });
    });
    body.querySelector('#btn-hm-inspect').addEventListener('click', () => {
      ui.inspectGallery = selG;
      ui.tab = 'dash';
      render();
    });
  }

  function renderBacklogTab(body, state) {
    const findings = state.findings || [];
    body.innerHTML = `
      <div class="card form-stack">
        <div>
          <h3 style="margin:0;font-size:1rem;">Backlog Temuan Inspeksi</h3>
          <div class="muted text-xs">Daftar roller bermasalah hasil patrol lapangan untuk jadwal penggantian</div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Tanggal</th><th>Lokasi</th><th>Gejala</th><th>Prioritas</th><th>Pelapor</th><th>Status</th><th>Catatan</th><th style="text-align:right;">Aksi</th>
              </tr>
            </thead>
            <tbody>
              ${findings.map(f => `
                <tr>
                  <td>${esc(f.date)}</td>
                  <td class="fw-bold">G ${f.gallery} · PP ${f.pp} · #${f.idler}</td>
                  <td>${esc(f.symptom)}</td>
                  <td><span class="badge ${f.priority === 'Segera Ganti' ? 'badge-danger' : 'badge-warn'}">${esc(f.priority)}</span></td>
                  <td>${esc(f.tech)}</td>
                  <td><span class="badge ${f.status === 'Open' ? 'badge-warn' : 'badge-ok'}">${esc(f.status)}</span></td>
                  <td class="muted">${esc(f.note)}</td>
                  <td style="text-align:right;">
                    ${f.status === 'Open'
                      ? `<button type="button" class="btn btn-sm btn-primary" data-proc-find="${f.gallery}|${f.pp}|${f.idler}">Proses Ganti</button>`
                      : '<span class="muted text-xs">Selesai</span>'}
                  </td>
                </tr>
              `).join('') || '<tr><td colspan="8" class="empty-state">Belum ada temuan inspeksi.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;

    body.querySelectorAll('[data-proc-find]').forEach(el => {
      el.addEventListener('click', () => {
        const [g, pp, idler] = el.getAttribute('data-proc-find').split('|').map(Number);
        onJumpToTechReplace({ gallery: g, pp, idler, mode: 'replace' });
      });
    });
  }

  function getFilteredHistory(state) {
    const q = ui.filterSearch.toLowerCase();
    return sortRecordsDesc(state.records || []).filter(r => {
      if (ui.filterPP && String(r.pp) !== ui.filterPP) return false;
      if (ui.filterSize && r.size !== ui.filterSize) return false;
      if (ui.filterCond && r.cond !== ui.filterCond) return false;
      if (q && !`g ${r.gallery} g${r.gallery} pp ${r.pp} #${r.idler} ${r.failure_mode} ${r.note} ${r.tech}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function renderHistoryRowsHtml(filtered) {
    return filtered.map(r => `
      <tr>
        <td>${esc(r.date)}</td>
        <td class="fw-bold">G ${r.gallery} · PP ${r.pp} · #${r.idler}</td>
        <td>
          ${esc(r.size)} · <span class="badge ${r.cond === 'Baru' ? 'badge-ok' : 'badge-warn'}">${esc(r.cond)}</span>
          ${r.stock_discrepancy ? '<span class="badge badge-danger">Selisih Stok</span>' : ''}
        </td>
        <td class="tabular">${r.life_days !== null && r.life_days !== undefined ? `${r.life_days}h (${esc(r.prev_size)} ${esc(r.prev_cond)})` : 'Baseline'}</td>
        <td>${esc(r.failure_mode)}</td>
        <td class="muted">${esc(r.old_fate)}</td>
        <td>${esc(r.tech)}</td>
        <td class="muted">${esc(r.note || '-')}</td>
        <td style="text-align:right;">
          <button type="button" class="btn btn-sm" data-edit-rec="${esc(r.id)}">Edit</button>
          <button type="button" class="btn btn-sm btn-danger" data-del-rec="${esc(r.id)}">Hapus</button>
        </td>
      </tr>
    `).join('') || '<tr><td colspan="9" class="empty-state">Tidak ada riwayat sesuai filter.</td></tr>';
  }

  function bindHistoryRowButtons(body, state) {
    body.querySelectorAll('[data-edit-rec]').forEach(el => {
      el.addEventListener('click', () => onOpenEditModal(el.getAttribute('data-edit-rec')));
    });
    body.querySelectorAll('[data-del-rec]').forEach(el => {
      el.addEventListener('click', () => {
        const id = el.getAttribute('data-del-rec');
        const rec = (state.records || []).find(r => String(r.id) === String(id));
        const label = rec ? `G ${rec.gallery} · PP ${rec.pp} · Idler ${rec.idler} (${rec.date})` : id;
        openConfirm({
          rows: [
            ['Tindakan', 'Hapus Catatan Penggantian'],
            ['Lokasi', label],
            ['Efek Stok', rec ? `+1 ke ${rec.size} · ${rec.cond}` : '-']
          ],
          warning: 'Data riwayat akan dihapus permanen dan stok akan dikembalikan +1.',
          onConfirm: async () => {
            try {
              const user = getUser();
              const res = await api.deleteReplacement(id, user ? user.full_name : 'Admin');
              if (res.state) onStateUpdated(res.state);
              showMsg('Catatan berhasil dihapus dan stok dikembalikan (+1).');
            } catch (err) {
              showMsg(err.message || 'Gagal menghapus catatan', 'danger');
            }
          }
        });
      });
    });
  }

  function renderHistoryTab(body, state) {
    const filtered = getFilteredHistory(state);
    const ppOpts = Array.from({ length: TOTAL_PPS }, (_, i) => `<option value="${i + 1}" ${ui.filterPP === String(i + 1) ? 'selected' : ''}>PP ${i + 1}</option>`).join('');

    body.innerHTML = `
      <div class="card form-stack">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <h3 style="margin:0;font-size:1rem;">Riwayat &amp; Edit Penggantian (<span id="hist-count">${filtered.length}</span>)</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input id="hist-q" class="input" style="width:180px;min-height:38px;" type="text" value="${esc(ui.filterSearch)}" placeholder="Cari G 15 / penyebab..." />
            <select id="hist-pp" class="select" style="width:auto;min-height:38px;"><option value="">Semua PP</option>${ppOpts}</select>
            <select id="hist-size" class="select" style="width:auto;min-height:38px;">
              <option value="">Semua Ukuran</option>
              <option value="Normal" ${ui.filterSize === 'Normal' ? 'selected' : ''}>Normal</option>
              <option value="Heavy" ${ui.filterSize === 'Heavy' ? 'selected' : ''}>Heavy</option>
            </select>
            <select id="hist-cond" class="select" style="width:auto;min-height:38px;">
              <option value="">Baru &amp; Refurbish</option>
              <option value="Baru" ${ui.filterCond === 'Baru' ? 'selected' : ''}>Baru</option>
              <option value="Refurbish" ${ui.filterCond === 'Refurbish' ? 'selected' : ''}>Refurbish</option>
            </select>
            <button type="button" id="btn-export-csv" class="btn btn-sm btn-primary">Ekspor CSV</button>
          </div>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Tanggal</th><th>Lokasi</th><th>Dipasang</th><th>Umur Roller Lama</th><th>Penyebab</th><th>Roller Lama</th><th>Teknisi</th><th>Catatan</th><th style="text-align:right;">Aksi</th>
              </tr>
            </thead>
            <tbody id="hist-tbody">${renderHistoryRowsHtml(filtered)}</tbody>
          </table>
        </div>
      </div>
    `;

    const refreshRowsOnly = () => {
      const nextFiltered = getFilteredHistory(getState());
      body.querySelector('#hist-count').textContent = String(nextFiltered.length);
      body.querySelector('#hist-tbody').innerHTML = renderHistoryRowsHtml(nextFiltered);
      bindHistoryRowButtons(body, getState());
    };

    body.querySelector('#hist-q').addEventListener('input', (e) => {
      ui.filterSearch = e.target.value;
      refreshRowsOnly();
    });
    body.querySelector('#hist-pp').addEventListener('change', (e) => { ui.filterPP = e.target.value; refreshRowsOnly(); });
    body.querySelector('#hist-size').addEventListener('change', (e) => { ui.filterSize = e.target.value; refreshRowsOnly(); });
    body.querySelector('#hist-cond').addEventListener('change', (e) => { ui.filterCond = e.target.value; refreshRowsOnly(); });

    body.querySelector('#btn-export-csv').addEventListener('click', () => {
      const csv = buildCsvExport(getFilteredHistory(getState()));
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `tube-conveyor-history-${localToday()}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    bindHistoryRowButtons(body, state);
  }

  function renderStockTab(body, state) {
    const stockCards = STOCK_CATEGORIES.map(cat => {
      const qty = Number(state.stock[cat] || 0);
      const min = Number((state.stockMin && state.stockMin[cat]) || 4);
      const isLow = qty <= min;
      return `
        <div class="card" style="${isLow ? 'border-color:var(--warning);' : ''}">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="muted text-xs">${cat.replace('|', ' · ')}</span>
            <span class="badge ${qty < 0 ? 'badge-danger' : isLow ? 'badge-warn' : 'badge-ok'}">${qty < 0 ? 'Minus' : isLow ? 'Menipis' : 'Aman'}</span>
          </div>
          <div class="kpi-val tabular">${qty} pcs</div>
          <div class="muted text-xs">Batas min: ${min} pcs</div>
        </div>
      `;
    }).join('');

    body.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <div class="grid-4">${stockCards}</div>

        <div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
          <div>
            <h3 style="margin:0;font-size:0.98rem;">Antrean Roller Bekas (Menunggu Refurbish)</h3>
            <div class="muted text-xs">Konversikan ke stok Refurbish siap pakai setelah selesai diperbaiki di workshop</div>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <div class="subcard" style="display:flex;align-items:center;gap:8px;">
              <span>Normal Antre: <strong>${Number(state.refurbQueue.Normal || 0)}</strong></span>
              <button type="button" class="btn btn-sm btn-primary" data-conv-refurb="Normal">+1 Jadi Stok</button>
            </div>
            <div class="subcard" style="display:flex;align-items:center;gap:8px;">
              <span>Heavy Antre: <strong>${Number(state.refurbQueue.Heavy || 0)}</strong></span>
              <button type="button" class="btn btn-sm btn-primary" data-conv-refurb="Heavy">+1 Jadi Stok</button>
            </div>
          </div>
        </div>

        <div class="grid-3">
          <form id="stock-adjust-form" class="card form-stack">
            <h3 style="margin:0;font-size:0.98rem;">Input / Opname Stok</h3>
            <div>
              <label class="field-label" for="stk-cat">Kategori Roller</label>
              <select id="stk-cat" class="select">
                <option value="Normal|Baru">Normal · Baru</option>
                <option value="Normal|Refurbish">Normal · Refurbish</option>
                <option value="Heavy|Baru">Heavy · Baru</option>
                <option value="Heavy|Refurbish">Heavy · Refurbish</option>
              </select>
            </div>
            <div>
              <label class="field-label" for="stk-delta">Jumlah Masuk/Koreksi (+/-)</label>
              <input id="stk-delta" class="input" type="number" value="5" required />
            </div>
            <div>
              <label class="field-label" for="stk-note">Keterangan (PO / Opname)</label>
              <input id="stk-note" class="input" type="text" placeholder="Contoh: PO-2026-120" />
            </div>
            <button type="submit" class="btn btn-primary btn-block">Simpan Mutasi Stok</button>
          </form>

          <div class="card form-stack">
            <h3 style="margin:0;font-size:0.98rem;">Log Mutasi Stok Terakhir</h3>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Tanggal</th><th>Kategori</th><th>Perubahan</th><th>Keterangan</th><th>Oleh</th></tr></thead>
                <tbody>
                  ${(state.stockLogs || []).slice(0, 15).map(l => `
                    <tr>
                      <td>${esc(l.date)}</td>
                      <td>${esc(String(l.category).replace('|', ' · '))}</td>
                      <td class="fw-bold" style="color:${l.delta > 0 ? 'var(--success)' : 'var(--warning)'};">${l.delta > 0 ? '+' + l.delta : l.delta}</td>
                      <td class="muted">${esc(l.note)}</td>
                      <td>${esc(l.actor)}</td>
                    </tr>
                  `).join('') || '<tr><td colspan="5" class="empty-state">Belum ada log mutasi stok.</td></tr>'}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;

    body.querySelectorAll('[data-conv-refurb]').forEach(el => {
      el.addEventListener('click', async () => {
        try {
          const size = el.getAttribute('data-conv-refurb');
          const user = getUser();
          const res = await api.convertRefurbQueue({ size, qty: 1, actor: user ? user.full_name : 'Admin' });
          if (res.state) onStateUpdated(res.state);
          showMsg(`1 roller ${size} berhasil dikonversi ke stok Refurbish.`);
        } catch (err) {
          showMsg(err.message || 'Gagal mengonversi antrean refurbish', 'danger');
        }
      });
    });

    body.querySelector('#stock-adjust-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const category = body.querySelector('#stk-cat').value;
        const delta = Number(body.querySelector('#stk-delta').value) || 0;
        const note = body.querySelector('#stk-note').value.trim() || 'Penyesuaian Admin';
        if (delta === 0) return;
        const user = getUser();
        const res = await api.adjustStock({ category, delta, note, actor: user ? user.full_name : 'Admin' });
        if (res.state) onStateUpdated(res.state);
        showMsg(`Stok ${category.replace('|', ' ')} diperbarui (${delta > 0 ? '+' + delta : delta}).`);
      } catch (err) {
        showMsg(err.message || 'Gagal memperbarui stok', 'danger');
      }
    });
  }

  function renderSettingsTab(body, state) {
    const curGasUrl = storage.loadGasUrl();
    const leftLabel = (state.settings && state.settings.left_label) || 'Sisi Barat';
    const rightLabel = (state.settings && state.settings.right_label) || 'Sisi Timur';

    body.innerHTML = `
      <div class="grid-2">
        <form id="gas-settings-form" class="card form-stack">
          <h3 style="margin:0;font-size:1rem;">Koneksi Bank Data Google Drive (Apps Script)</h3>
          <div>
            <label class="field-label" for="cfg-gas-url">Web App URL Apps Script</label>
            <input id="cfg-gas-url" class="input" type="url" value="${esc(curGasUrl)}" placeholder="https://script.google.com/macros/s/.../exec" />
            <div class="muted text-xs" style="margin-top:4px;">Kosongkan jika ingin memakai Mode Demo Lokal.</div>
          </div>
          <div class="seg-2">
            <div>
              <label class="field-label" for="cfg-left">Label Kiri Diagram</label>
              <input id="cfg-left" class="input" type="text" value="${esc(leftLabel)}" />
            </div>
            <div>
              <label class="field-label" for="cfg-right">Label Kanan Diagram</label>
              <input id="cfg-right" class="input" type="text" value="${esc(rightLabel)}" />
            </div>
          </div>
          <button type="submit" class="btn btn-primary">Simpan &amp; Hubungkan</button>
        </form>

        <div class="card form-stack">
          <h3 style="margin:0;font-size:1rem;">Manajemen Akun Login</h3>
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${(state.users || []).map(u => `
              <div class="subcard" style="display:flex;justify-content:space-between;align-items:center;">
                <div><strong>${esc(u.username)}</strong> · <span class="muted text-xs">${esc(u.full_name)}</span></div>
                <span class="badge ${u.role === 'admin' ? 'badge-info' : 'badge-neutral'}">${u.role === 'admin' ? 'Admin' : 'Teknisi'}</span>
              </div>
            `).join('')}
          </div>
          <form id="add-user-form" class="subcard form-stack">
            <strong class="text-xs">Tambah / Perbarui Akun</strong>
            <div class="seg-2">
              <input id="usr-name" class="input" type="text" placeholder="Username (mis. budi.tech)" required />
              <input id="usr-full" class="input" type="text" placeholder="Nama Lengkap" required />
            </div>
            <div class="seg-2">
              <input id="usr-pass" class="input" type="text" placeholder="Password / PIN" required />
              <select id="usr-role" class="select">
                <option value="tech">Teknisi</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <button type="submit" class="btn btn-sm btn-primary">Simpan Akun</button>
          </form>
        </div>

        <form id="baseline-import-form" class="card form-stack" style="grid-column:1/-1;">
          <h3 style="margin:0;font-size:1rem;">Import Baseline CSV (Opsional)</h3>
          <div class="muted text-xs">
            Tempel data CSV dengan format per baris: <code>YYYY-MM-DD,gallery,pp,idler,Normal|Heavy,Baru|Refurbish,catatan</code> (tanpa memotong stok saat ini).
          </div>
          <textarea id="baseline-csv-text" class="input" rows="4" style="min-height:96px;font-family:monospace;" placeholder="2026-06-01,15,1,11,Normal,Baru,Komisioning awal"></textarea>
          <div>
            <button type="submit" class="btn btn-primary">Import Baseline Sekarang</button>
          </div>
        </form>
      </div>
    `;

    body.querySelector('#gas-settings-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const url = body.querySelector('#cfg-gas-url').value.trim();
        const left_label = body.querySelector('#cfg-left').value.trim() || 'Sisi Barat';
        const right_label = body.querySelector('#cfg-right').value.trim() || 'Sisi Timur';
        storage.saveGasUrl(url);
        await api.updateSettings({ left_label, right_label });
        const fresh = await api.fetchState();
        onStateUpdated(fresh);
        showMsg(url ? 'Terhubung ke Google Apps Script & pengaturan tersimpan!' : 'Pengaturan disimpan (Mode Demo Lokal).');
      } catch (err) {
        showMsg(err.message || 'Gagal menyimpan pengaturan / koneksi Drive', 'danger');
      }
    });

    body.querySelector('#add-user-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api.saveUser({
          username: body.querySelector('#usr-name').value.trim(),
          full_name: body.querySelector('#usr-full').value.trim(),
          pass: body.querySelector('#usr-pass').value,
          role: body.querySelector('#usr-role').value
        });
        if (res.state) onStateUpdated(res.state);
        showMsg('Akun pengguna berhasil disimpan.');
      } catch (err) {
        showMsg(err.message || 'Gagal menyimpan akun', 'danger');
      }
    });

    body.querySelector('#baseline-import-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const raw = body.querySelector('#baseline-csv-text').value.trim();
        if (!raw) return;
        const rows = raw.split(/\r?\n/).map(line => {
          const [date, gallery, pp, idler, size, cond, ...rest] = line.split(',').map(s => s.trim());
          return { date, gallery: Number(gallery), pp: Number(pp), idler: Number(idler), size, cond, note: rest.join(', ') };
        });
        const user = getUser();
        const res = await api.importBaselineCsv(rows, user ? user.full_name : 'Admin');
        if (res.state) onStateUpdated(res.state);
        showMsg(`Berhasil mengimpor ${res.imported} data baseline.`);
      } catch (err) {
        showMsg(err.message || 'Gagal mengimpor baseline CSV', 'danger');
      }
    });
  }

  return {
    render,
    switchTab(tab) {
      ui.tab = tab;
      render();
    }
  };
}
