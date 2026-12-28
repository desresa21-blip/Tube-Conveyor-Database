import { HEX_SLOTS } from './config.js';
import { daysBetween, sortRecordsDesc } from './domain.js';

function esc(str) {
  return String(str || '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

export function renderFig41Svg(containerEl, opts) {
  const {
    gallery,
    pp,
    selectedIdler,
    recordsForPlate = [],
    findingsForPlate = [],
    leftLabel = 'Sisi Barat',
    rightLabel = 'Sisi Timur',
    referenceDate = new Date().toISOString().slice(0, 10),
    onSelectIdler
  } = opts;

  const latestByIdler = new Map();
  for (const r of sortRecordsDesc(recordsForPlate)) {
    if (!latestByIdler.has(r.idler)) {
      latestByIdler.set(r.idler, r);
    }
  }

  const findingByIdler = new Map();
  for (const f of findingsForPlate) {
    if (f.status === 'Open') findingByIdler.set(f.idler, f);
  }

  const idlersMarkup = HEX_SLOTS.map(slot => {
    const latest = latestByIdler.get(slot.num);
    const finding = findingByIdler.get(slot.num);
    const age = latest ? daysBetween(latest.date, referenceDate) : null;
    const isSel = Number(selectedIdler) === slot.num;

    let statusClass = 'idler-default';
    if (isSel) statusClass = 'idler-selected';
    else if (finding && finding.priority === 'Segera Ganti') statusClass = 'idler-critical';
    else if (finding) statusClass = 'idler-warn';
    else if (age !== null && age <= 30) statusClass = 'idler-fresh';
    else if (age !== null && age > 180) statusClass = 'idler-warn';

    return `
      <g class="roller-hit ${statusClass}" data-idler="${slot.num}" role="button" tabindex="0" aria-label="Idler ${slot.num} (${slot.strand})">
        <circle cx="${slot.cx}" cy="${slot.cy}" r="24" fill="transparent" />
        <g transform="translate(${slot.cx}, ${slot.cy}) rotate(${slot.rot})">
          <rect class="roller-body" x="-26" y="-10" width="52" height="20" rx="6" />
        </g>
        <circle class="roller-badge" cx="${slot.cx}" cy="${slot.cy}" r="13" />
        <text class="roller-num" x="${slot.cx}" y="${slot.cy + 4.5}" text-anchor="middle">${slot.num}</text>
      </g>
    `;
  }).join('');

  containerEl.innerHTML = `
    <div class="fig41-orientation">
      <span>&larr; ${esc(leftLabel)}</span>
      <strong>G ${Number(gallery)} · PP ${Number(pp)}</strong>
      <span>${esc(rightLabel)} &rarr;</span>
    </div>
    <svg viewBox="0 0 320 426" class="fig41-svg" aria-label="Diagram Partition Plate Fig. 41">
      <rect class="plate-body" x="30" y="20" width="260" height="386" rx="16" />
      <text class="strand-dir" x="160" y="13" text-anchor="middle">&larr; a: Upper Strand (Conveying)</text>
      <circle class="tube-hole" cx="160" cy="116" r="40" />
      <text class="tube-label" x="160" y="113" text-anchor="middle">UPPER</text>
      <text class="tube-sub" x="160" y="129" text-anchor="middle">1 – 6</text>

      <circle class="tube-hole" cx="160" cy="308" r="40" />
      <text class="tube-label" x="160" y="305" text-anchor="middle">LOWER (BC)</text>
      <text class="tube-sub" x="160" y="321" text-anchor="middle">7 – 12</text>

      <text class="strand-dir" x="160" y="421" text-anchor="middle">b: Lower Strand (Return) &rarr;</text>
      ${idlersMarkup}
    </svg>
  `;

  if (typeof onSelectIdler === 'function') {
    containerEl.querySelectorAll('[data-idler]').forEach(el => {
      const pick = () => onSelectIdler(Number(el.getAttribute('data-idler')));
      el.addEventListener('click', pick);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          pick();
        }
      });
    });
  }
}

export function renderTrendChartSvg(containerEl, trendData) {
  if (!trendData || trendData.length === 0) {
    containerEl.innerHTML = `<p class="empty-state">Belum ada data tren bulanan.</p>`;
    return;
  }

  const maxVal = Math.max(4, ...trendData.map(d => d.baru + d.refurbish));
  const W = 460;
  const H = 220;
  const padL = 34;
  const padT = 20;
  const padB = 30;
  const chartH = H - padT - padB;
  const slotW = (W - padL - 16) / trendData.length;

  const bars = trendData.map((d, i) => {
    const bw = Math.min(38, slotW - 18);
    const x = padL + i * slotW + (slotW - bw) / 2;
    const total = d.baru + d.refurbish;
    const totalH = (total / maxVal) * chartH;
    const baruH = (d.baru / maxVal) * chartH;
    const refurbH = (d.refurbish / maxVal) * chartH;
    const yBaru = padT + chartH - baruH;
    const yTop = padT + chartH - totalH;

    return `
      <rect class="bar-baru" x="${x}" y="${yBaru}" width="${bw}" height="${baruH}" rx="3" />
      <rect class="bar-refurb" x="${x}" y="${yTop}" width="${bw}" height="${refurbH}" rx="3" />
      <text class="axis-label" x="${x + bw / 2}" y="${H - 9}" text-anchor="middle">${esc(d.label)}</text>
      ${total > 0 ? `<text class="bar-val" x="${x + bw / 2}" y="${yTop - 5}" text-anchor="middle">${total}</text>` : ''}
    `;
  }).join('');

  containerEl.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" class="chart-svg">
      <line class="axis-line" x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + chartH}" />
      <line class="axis-line" x1="${padL}" y1="${padT + chartH}" x2="${W - 10}" y2="${padT + chartH}" />
      <text class="axis-label" x="${padL - 6}" y="${padT + 8}" text-anchor="end">${maxVal}</text>
      <text class="axis-label" x="${padL - 6}" y="${padT + chartH}" text-anchor="end">0</text>
      ${bars}
    </svg>
  `;
}

export function renderParetoChartSvg(containerEl, paretoResult) {
  const items = (paretoResult && paretoResult.items) ? paretoResult.items.slice(0, 8) : [];
  if (items.length === 0) {
    containerEl.innerHTML = `<p class="empty-state">Belum ada data penggantian untuk analisis Pareto 80:20.</p>`;
    return;
  }

  const W = 480;
  const H = 230;
  const padL = 34;
  const padR = 40;
  const padT = 20;
  const padB = 42;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;
  const maxC = Math.max(1, ...items.map(i => i.count));
  const slotW = chartW / items.length;
  const y80 = padT + chartH * 0.2;

  const points = items.map((it, idx) => {
    const cx = padL + idx * slotW + slotW / 2;
    const cy = padT + chartH * (1 - it.cumPct / 100);
    return `${cx},${cy}`;
  }).join(' ');

  const barsAndDots = items.map((it, idx) => {
    const bw = Math.min(34, slotW - 12);
    const x = padL + idx * slotW + (slotW - bw) / 2;
    const bh = (it.count / maxC) * chartH;
    const y = padT + chartH - bh;
    const cx = x + bw / 2;
    const cy = padT + chartH * (1 - it.cumPct / 100);
    const shortLabel = it.key.length > 10 ? it.key.slice(0, 9) + '…' : it.key;

    return `
      <rect data-pareto-bar="${esc(it.key)}" class="${it.isVital ? 'pareto-bar-vital' : 'pareto-bar-rest'}" x="${x}" y="${y}" width="${bw}" height="${bh}" rx="3" />
      <text class="bar-val" x="${cx}" y="${y - 5}" text-anchor="middle">${it.count}</text>
      <text class="axis-label" x="${cx}" y="${H - 12}" text-anchor="middle">${esc(shortLabel)}</text>
      <circle class="pareto-dot" cx="${cx}" cy="${cy}" r="3.5" />
    `;
  }).join('');

  containerEl.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" class="chart-svg">
      <line class="axis-line" x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + chartH}" />
      <line class="axis-line" x1="${padL}" y1="${padT + chartH}" x2="${W - padR}" y2="${padT + chartH}" />
      <line class="pareto-80-line" x1="${padL}" y1="${y80}" x2="${W - padR}" y2="${y80}" />
      <text class="pareto-80-label" x="${W - padR + 4}" y="${y80 + 4}">80%</text>
      <polyline class="pareto-curve" fill="none" points="${points}" />
      ${barsAndDots}
    </svg>
  `;
}
