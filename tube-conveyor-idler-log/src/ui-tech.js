import { TOTAL_GALLERIES, TOTAL_PPS, HEX_SLOTS, FAILURE_MODES, FINDING_SYMPTOMS } from './config.js';
import { daysBetween, validateReplacementInput, getLatestForPosition, sortRecordsDesc } from './domain.js';
import { renderFig41Svg } from './svg-fig41.js';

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

export function createTechView({ container, getState, getUser, createTxId, openConfirm, onSubmitReplace, onSubmitFinding }) {
  const ui = {
    tab: 'input',
    gallery: 15,
    pp: 1,
    idler: 11,
    actionMode: 'replace',
    size: 'Normal',
    cond: 'Refurbish',
    failureMode: FAILURE_MODES[0],
    oldFate: 'Antrean Refurbish',
    symptom: FINDING_SYMPTOMS[0],
    priority: 'Pantau',
    date: localToday(),
    note: '',
    toastMsg: '',
    toastKind: 'ok'
  };

  function render() {
    const state = getState();
    if (!state) return;

    const totalGalleries = (state.settings && state.settings.total_galleries) || TOTAL_GALLERIES;
    const leftLabel = (state.settings && state.settings.left_label) || 'Sisi Barat';
    const rightLabel = (state.settings && state.settings.right_label) || 'Sisi Timur';
    const today = localToday();

    const recordsForPlate = (state.records || []).filter(r => r.gallery === ui.gallery && r.pp === ui.pp);
    const findingsForPlate = (state.findings || []).filter(f => f.status === 'Open' && f.gallery === ui.gallery && f.pp === ui.pp);

    const latestIdler = getLatestForPosition(recordsForPlate, ui.gallery, ui.pp, ui.idler);
    const openFindingIdler = findingsForPlate.find(f => f.idler === ui.idler) || null;

    const slotMeta = HEX_SLOTS.find(s => s.num === ui.idler) || HEX_SLOTS[0];
    const sideText = slotMeta.side === 'Kiri' ? leftLabel : (slotMeta.side === 'Kanan' ? rightLabel : 'Tengah');

    const galleryOptions = Array.from({ length: totalGalleries }, (_, i) => {
      const g = i + 1;
      return `<option value="${g}" ${g === ui.gallery ? 'selected' : ''}>Gallery ${g} (G ${g})</option>`;
    }).join('');

    const ppButtons = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(p => {
      const cnt = (state.records || []).filter(r => r.gallery === ui.gallery && r.pp === p).length;
      const hasOpen = (state.findings || []).some(f => f.status === 'Open' && f.gallery === ui.gallery && f.pp === p);
      return `
        <button type="button" class="pp-btn ${ui.pp === p ? 'active' : ''}" data-pp="${p}">
          ${hasOpen ? '<span class="pp-dot" title="Ada temuan aktif"></span>' : ''}
          <div>PP ${p}</div>
          <div class="text-xs" style="opacity:0.8;font-weight:500;">${cnt} log</div>
        </button>
      `;
    }).join('');

    const curStockKey = `${ui.size}|${ui.cond}`;
    const curStockQty = Number((state.stock && state.stock[curStockKey]) ?? 0);
    const stockZeroWarn = ui.actionMode === 'replace' && curStockQty <= 0
      ? `<div class="alert-bar alert-warn">Stok ${ui.size} · ${ui.cond} di sistem tercatat ${curStockQty} pcs. Tetap dapat disubmit (ditandai selisih stok untuk Admin).</div>`
      : '';

    const toastHtml = ui.toastMsg
      ? `<div class="alert-bar ${ui.toastKind === 'warn' ? 'alert-warn' : 'alert-ok'}">${esc(ui.toastMsg)}</div>`
      : '';

    container.innerHTML = `
      <div class="tech-shell">
        <div class="tab-bar">
          <button type="button" class="tab-btn ${ui.tab === 'input' ? 'active' : ''}" data-tech-tab="input" style="flex:1;">
            Input Lokasi &amp; Aksi
          </button>
          <button type="button" class="tab-btn ${ui.tab === 'list' ? 'active' : ''}" data-tech-tab="list" style="flex:1;">
            Riwayat &amp; Temuan (${(state.findings || []).filter(f => f.status === 'Open').length})
          </button>
        </div>

        ${toastHtml}

        ${ui.tab === 'input' ? `
          <!-- Step 1: Gallery -->
          <div class="card form-stack">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong class="text-sm">1. Pilih Gallery (1 – ${totalGalleries})</strong>
              <span class="badge badge-info">G ${ui.gallery}</span>
            </div>
            <div class="gallery-stepper">
              <button type="button" class="btn btn-sm" data-g-step="-10">-10</button>
              <button type="button" class="btn btn-sm" data-g-step="-1">&lsaquo;</button>
              <input id="tech-g-num" class="input gallery-num-input tabular" type="number" inputmode="numeric" min="1" max="${totalGalleries}" value="${ui.gallery}" aria-label="Nomor Gallery" />
              <button type="button" class="btn btn-sm" data-g-step="1">&rsaquo;</button>
              <button type="button" class="btn btn-sm" data-g-step="10">+10</button>
            </div>
            <select id="tech-g-select" class="select" aria-label="Daftar Gallery">${galleryOptions}</select>
          </div>

          <!-- Step 2: Partition Plate -->
          <div class="card form-stack">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <strong class="text-sm">2. Partition Plate (PP 1 – PP ${TOTAL_PPS})</strong>
              <span class="muted text-xs">&larr; Arah Conveying (a)</span>
            </div>
            <div class="pp-grid">${ppButtons}</div>
          </div>

          <!-- Step 3: Fig. 41 Diagram -->
          <div class="card form-stack">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <strong class="text-sm">3. Ketuk Posisi Idler (Fig. 41)</strong>
              <span class="badge badge-info">G ${ui.gallery} · PP ${ui.pp} · Idler ${ui.idler}</span>
            </div>
            <div id="tech-fig41-host" class="subcard"></div>
            <div class="subcard" style="display:flex;flex-direction:column;gap:4px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <strong class="text-sm">G ${ui.gallery} · PP ${ui.pp} · Idler ${ui.idler} (${esc(slotMeta.strand)}, ${esc(sideText)})</strong>
                ${latestIdler ? `<span class="badge badge-neutral">${daysBetween(latestIdler.date, today)} hari terpasang</span>` : ''}
              </div>
              ${openFindingIdler ? `<div class="text-xs fw-bold" style="color:var(--danger);">Temuan Aktif: ${esc(openFindingIdler.symptom)} (${esc(openFindingIdler.priority)}) · ${esc(openFindingIdler.date)}</div>` : ''}
              ${latestIdler
                ? `<div class="muted text-xs">Terakhir diganti: <strong>${esc(latestIdler.date)}</strong> · ${esc(latestIdler.size)} (${esc(latestIdler.cond)}) · ${esc(latestIdler.failure_mode || '-')}</div>`
                : `<div class="muted text-xs">Belum ada riwayat penggantian tercatat di posisi ini.</div>`}
            </div>
          </div>

          <!-- Step 4: Action Form -->
          <div class="card form-stack">
            <strong class="text-sm">4. Jenis Tindakan &amp; Detail</strong>
            <div class="seg-2">
              <button type="button" class="seg-btn ${ui.actionMode === 'replace' ? 'active' : ''}" data-action-mode="replace">
                Ganti Roller
              </button>
              <button type="button" class="seg-btn ${ui.actionMode === 'finding' ? 'active' : ''}" data-action-mode="finding">
                Lapor Temuan / Noise
              </button>
            </div>

            ${ui.actionMode === 'replace' ? `
              <div>
                <span class="field-label">Ukuran Roller</span>
                <div class="seg-2">
                  <button type="button" class="seg-btn ${ui.size === 'Normal' ? 'active' : ''}" data-size="Normal">
                    Normal
                    <div class="muted text-xs">Stok: ${Number(state.stock['Normal|Baru'] || 0) + Number(state.stock['Normal|Refurbish'] || 0)}</div>
                  </button>
                  <button type="button" class="seg-btn ${ui.size === 'Heavy' ? 'active' : ''}" data-size="Heavy">
                    Heavy
                    <div class="muted text-xs">Stok: ${Number(state.stock['Heavy|Baru'] || 0) + Number(state.stock['Heavy|Refurbish'] || 0)}</div>
                  </button>
                </div>
              </div>

              <div>
                <span class="field-label">Kondisi Roller Pengganti</span>
                <div class="seg-2">
                  <button type="button" class="seg-btn ${ui.cond === 'Baru' ? 'active' : ''}" data-cond="Baru">
                    Baru
                    <div class="muted text-xs">Stok ${ui.size}: ${Number(state.stock[ui.size + '|Baru'] || 0)}</div>
                  </button>
                  <button type="button" class="seg-btn ${ui.cond === 'Refurbish' ? 'active' : ''}" data-cond="Refurbish">
                    Refurbish
                    <div class="muted text-xs">Stok ${ui.size}: ${Number(state.stock[ui.size + '|Refurbish'] || 0)}</div>
                  </button>
                </div>
              </div>

              ${stockZeroWarn}

              <div>
                <span class="field-label">Penyebab Kerusakan</span>
                <div class="chips">
                  ${FAILURE_MODES.map(m => `<button type="button" class="chip ${ui.failureMode === m ? 'active' : ''}" data-cause="${esc(m)}">${esc(m)}</button>`).join('')}
                </div>
              </div>

              <div>
                <span class="field-label">Status Roller Lama yang Dilepas</span>
                <div class="seg-2">
                  <button type="button" class="seg-btn ${ui.oldFate === 'Antrean Refurbish' ? 'active' : ''}" data-fate="Antrean Refurbish">Kirim Refurbish</button>
                  <button type="button" class="seg-btn ${ui.oldFate === 'Scrap' ? 'active' : ''}" data-fate="Scrap">Scrap / Afkir</button>
                </div>
              </div>
            ` : `
              <div>
                <span class="field-label">Gejala Temuan (Abnormal Noise / Inspeksi)</span>
                <div class="chips">
                  ${FINDING_SYMPTOMS.map(s => `<button type="button" class="chip ${ui.symptom === s ? 'active' : ''}" data-symptom="${esc(s)}">${esc(s)}</button>`).join('')}
                </div>
              </div>
              <div>
                <span class="field-label">Tingkat Prioritas</span>
                <div class="seg-2">
                  <button type="button" class="seg-btn ${ui.priority === 'Pantau' ? 'active' : ''}" data-prio="Pantau">Pantau (Kuning)</button>
                  <button type="button" class="seg-btn ${ui.priority === 'Segera Ganti' ? 'active' : ''}" data-prio="Segera Ganti">Segera Ganti (Merah)</button>
                </div>
              </div>
            `}

            <div class="seg-2">
              <div>
                <label class="field-label" for="tech-date">Tanggal</label>
                <input id="tech-date" class="input" type="date" value="${esc(ui.date)}" />
              </div>
              <div>
                <label class="field-label" for="tech-note">Catatan (Opsional)</label>
                <input id="tech-note" class="input" type="text" value="${esc(ui.note)}" placeholder="Mis. bunyi / macet..." />
              </div>
            </div>

            <button type="button" id="btn-tech-prepare-submit" class="btn btn-primary btn-block" style="min-height:50px;font-size:0.96rem;">
              ${ui.actionMode === 'replace' ? 'Submit Penggantian (-1 Stok)' : 'Submit Temuan ke Backlog'}
            </button>
          </div>
        ` : `
          <!-- Tab 2: Recent & Open Findings -->
          <div class="card form-stack">
            <strong class="text-sm">Temuan Belum Diganti (Backlog)</strong>
            ${(state.findings || []).filter(f => f.status === 'Open').map(f => `
              <div class="subcard" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <div>
                  <div class="fw-bold text-sm">G ${f.gallery} · PP ${f.pp} · Idler ${f.idler}</div>
                  <div class="muted text-xs">${esc(f.date)} · ${esc(f.symptom)} · ${esc(f.note)}</div>
                </div>
                <div style="display:flex;align-items:center;gap:6px;">
                  <span class="badge ${f.priority === 'Segera Ganti' ? 'badge-danger' : 'badge-warn'}">${esc(f.priority)}</span>
                  <button type="button" class="btn btn-sm btn-primary" data-resolve-finding="${f.gallery}|${f.pp}|${f.idler}">Ganti</button>
                </div>
              </div>
            `).join('') || '<div class="empty-state">Tidak ada temuan terbuka.</div>'}
          </div>

          <div class="card form-stack">
            <strong class="text-sm">Penggantian Terbaru</strong>
            ${sortRecordsDesc(state.records || []).slice(0, 10).map(r => `
              <div class="subcard">
                <div style="display:flex;justify-content:space-between;gap:8px;">
                  <strong class="text-sm">G ${r.gallery} · PP ${r.pp} · Idler ${r.idler}</strong>
                  <span class="muted text-xs">${esc(r.date)}</span>
                </div>
                <div class="muted text-xs" style="margin-top:4px;">
                  ${esc(r.size)} · ${esc(r.cond)} · ${esc(r.failure_mode || '-')} · ${esc(r.tech)}
                </div>
              </div>
            `).join('') || '<div class="empty-state">Belum ada catatan penggantian.</div>'}
          </div>
        `}
      </div>
    `;

    if (ui.tab === 'input') {
      const figHost = container.querySelector('#tech-fig41-host');
      renderFig41Svg(figHost, {
        gallery: ui.gallery,
        pp: ui.pp,
        selectedIdler: ui.idler,
        recordsForPlate,
        findingsForPlate,
        leftLabel,
        rightLabel,
        referenceDate: today,
        onSelectIdler: (num) => {
          ui.idler = num;
          render();
        }
      });
    }

    bindEvents(totalGalleries, curStockQty);
  }

  function bindEvents(totalGalleries, curStockQty) {
    container.querySelectorAll('[data-tech-tab]').forEach(el => {
      el.addEventListener('click', () => {
        ui.tab = el.getAttribute('data-tech-tab');
        render();
      });
    });

    container.querySelectorAll('[data-g-step]').forEach(el => {
      el.addEventListener('click', () => {
        const delta = Number(el.getAttribute('data-g-step'));
        ui.gallery = Math.min(totalGalleries, Math.max(1, ui.gallery + delta));
        render();
      });
    });

    const gNum = container.querySelector('#tech-g-num');
    if (gNum) {
      gNum.addEventListener('change', () => {
        const val = parseInt(gNum.value, 10);
        if (Number.isInteger(val)) {
          ui.gallery = Math.min(totalGalleries, Math.max(1, val));
          render();
        }
      });
    }

    const gSel = container.querySelector('#tech-g-select');
    if (gSel) {
      gSel.addEventListener('change', () => {
        ui.gallery = Number(gSel.value) || 1;
        render();
      });
    }

    container.querySelectorAll('[data-pp]').forEach(el => {
      el.addEventListener('click', () => {
        ui.pp = Number(el.getAttribute('data-pp'));
        render();
      });
    });

    container.querySelectorAll('[data-action-mode]').forEach(el => {
      el.addEventListener('click', () => {
        ui.actionMode = el.getAttribute('data-action-mode');
        render();
      });
    });

    container.querySelectorAll('[data-size]').forEach(el => {
      el.addEventListener('click', () => { ui.size = el.getAttribute('data-size'); render(); });
    });
    container.querySelectorAll('[data-cond]').forEach(el => {
      el.addEventListener('click', () => { ui.cond = el.getAttribute('data-cond'); render(); });
    });
    container.querySelectorAll('[data-cause]').forEach(el => {
      el.addEventListener('click', () => { ui.failureMode = el.getAttribute('data-cause'); render(); });
    });
    container.querySelectorAll('[data-fate]').forEach(el => {
      el.addEventListener('click', () => { ui.oldFate = el.getAttribute('data-fate'); render(); });
    });
    container.querySelectorAll('[data-symptom]').forEach(el => {
      el.addEventListener('click', () => { ui.symptom = el.getAttribute('data-symptom'); render(); });
    });
    container.querySelectorAll('[data-prio]').forEach(el => {
      el.addEventListener('click', () => { ui.priority = el.getAttribute('data-prio'); render(); });
    });

    const dateInput = container.querySelector('#tech-date');
    if (dateInput) dateInput.addEventListener('change', () => { ui.date = dateInput.value; });
    const noteInput = container.querySelector('#tech-note');
    if (noteInput) noteInput.addEventListener('input', () => { ui.note = noteInput.value; });

    const submitBtn = container.querySelector('#btn-tech-prepare-submit');
    if (submitBtn) {
      submitBtn.addEventListener('click', () => {
        const user = getUser();
        const actor = user ? user.full_name : 'Teknisi';
        const loc = `G ${ui.gallery} · PP ${ui.pp} · Idler ${ui.idler}`;

        if (ui.actionMode === 'replace') {
          const payload = {
            client_tx_id: createTxId ? createTxId() : `tx-${Date.now()}`,
            date: ui.date || localToday(),
            gallery: ui.gallery,
            pp: ui.pp,
            idler: ui.idler,
            size: ui.size,
            cond: ui.cond,
            failure_mode: ui.failureMode,
            old_fate: ui.oldFate,
            tech: actor,
            note: ui.note.trim()
          };
          const check = validateReplacementInput(payload);
          if (!check.valid) {
            ui.toastKind = 'warn';
            ui.toastMsg = check.errors.join(', ');
            render();
            return;
          }
          openConfirm({
            rows: [
              ['Tindakan', 'Penggantian Roller'],
              ['Lokasi', loc],
              ['Roller Baru', `${ui.size} · ${ui.cond}`],
              ['Penyebab', ui.failureMode],
              ['Roller Lama', ui.oldFate],
              ['Tanggal', payload.date],
              ['Catatan', payload.note || '-']
            ],
            warning: curStockQty <= 0 ? `Stok ${ui.size} · ${ui.cond} di sistem saat ini ${curStockQty} pcs (akan tercatat sebagai selisih stok).` : '',
            onConfirm: async () => {
              const res = await onSubmitReplace(payload);
              ui.note = '';
              ui.toastKind = res.offline ? 'warn' : 'ok';
              ui.toastMsg = res.offline
                ? `Disimpan ke antrean offline HP (${loc}). Akan tersinkron otomatis saat sinyal ada.`
                : `Berhasil disimpan ke bank data: ${loc}`;
              render();
            }
          });
        } else {
          const payload = {
            client_tx_id: createTxId ? createTxId() : `tx-f-${Date.now()}`,
            date: ui.date || localToday(),
            gallery: ui.gallery,
            pp: ui.pp,
            idler: ui.idler,
            symptom: ui.symptom,
            priority: ui.priority,
            tech: actor,
            note: ui.note.trim()
          };
          openConfirm({
            rows: [
              ['Tindakan', 'Lapor Temuan (Backlog)'],
              ['Lokasi', loc],
              ['Gejala', ui.symptom],
              ['Prioritas', ui.priority],
              ['Tanggal', payload.date],
              ['Catatan', payload.note || '-']
            ],
            warning: '',
            onConfirm: async () => {
              const res = await onSubmitFinding(payload);
              ui.note = '';
              ui.toastKind = res.offline ? 'warn' : 'ok';
              ui.toastMsg = res.offline
                ? `Temuan disimpan ke antrean offline HP (${loc}).`
                : `Temuan berhasil masuk daftar backlog: ${loc}`;
              render();
            }
          });
        }
      });
    }

    container.querySelectorAll('[data-resolve-finding]').forEach(el => {
      el.addEventListener('click', () => {
        const [g, pp, idler] = el.getAttribute('data-resolve-finding').split('|').map(Number);
        ui.tab = 'input';
        ui.actionMode = 'replace';
        ui.gallery = g;
        ui.pp = pp;
        ui.idler = idler;
        render();
      });
    });
  }

  return {
    render,
    setLocation({ gallery, pp, idler, mode }) {
      if (gallery) ui.gallery = Number(gallery);
      if (pp) ui.pp = Number(pp);
      if (idler) ui.idler = Number(idler);
      if (mode) ui.actionMode = mode;
      ui.tab = 'input';
      render();
    }
  };
}
