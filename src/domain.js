import { TOTAL_GALLERIES, TOTAL_PPS, STOCK_CATEGORIES } from './config.js';

export function daysBetween(d1, d2) {
  if (!d1 || !d2) return 0;
  const t1 = Date.parse(String(d1).slice(0, 10) + 'T00:00:00Z');
  const t2 = Date.parse(String(d2).slice(0, 10) + 'T00:00:00Z');
  if (Number.isNaN(t1) || Number.isNaN(t2)) return 0;
  return Math.max(0, Math.round((t2 - t1) / 86400000));
}

export function recomputePositionLifecycles(records) {
  const cloned = records.map(r => ({ ...r }));
  const groups = new Map();

  for (const rec of cloned) {
    const key = `${rec.gallery}|${rec.pp}|${rec.idler}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(rec);
  }

  for (const list of groups.values()) {
    list.sort((a, b) => {
      const dateCmp = String(a.date).localeCompare(String(b.date));
      if (dateCmp !== 0) return dateCmp;
      return String(a.created_at || '').localeCompare(String(b.created_at || ''));
    });

    for (let i = 0; i < list.length; i++) {
      if (i === 0) {
        list[i].life_days = null;
        list[i].prev_size = null;
        list[i].prev_cond = null;
      } else {
        const prev = list[i - 1];
        list[i].life_days = daysBetween(prev.date, list[i].date);
        list[i].prev_size = prev.size;
        list[i].prev_cond = prev.cond;
      }
    }
  }

  return cloned;
}

export function computeServiceLifeStats(records) {
  const buckets = {};
  for (const cat of STOCK_CATEGORIES) {
    buckets[cat] = { sumDays: 0, count: 0, avgDays: 0 };
  }

  for (const r of records) {
    if (r.life_days === null || r.life_days === undefined) continue;
    if (!r.prev_size || !r.prev_cond) continue;
    const key = `${r.prev_size}|${r.prev_cond}`;
    if (!buckets[key]) continue;
    buckets[key].sumDays += Number(r.life_days) || 0;
    buckets[key].count += 1;
  }

  const out = {};
  for (const cat of STOCK_CATEGORIES) {
    const b = buckets[cat];
    out[cat] = {
      count: b.count,
      avgDays: b.count > 0 ? Math.round(b.sumDays / b.count) : 0
    };
  }
  return out;
}

export function computeMonthlyTrend(records, referenceDate, monthsCount = 6) {
  const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const ref = new Date(String(referenceDate).slice(0, 10) + 'T00:00:00Z');
  const baseYear = ref.getUTCFullYear();
  const baseMonth = ref.getUTCMonth();

  const buckets = [];
  for (let offset = monthsCount - 1; offset >= 0; offset--) {
    const d = new Date(Date.UTC(baseYear, baseMonth - offset, 1));
    const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    buckets.push({
      month: ym,
      label: MONTH_NAMES[d.getUTCMonth()],
      baru: 0,
      refurbish: 0,
      normal: 0,
      heavy: 0
    });
  }

  const byMonth = Object.fromEntries(buckets.map(b => [b.month, b]));
  for (const r of records) {
    const ym = String(r.date || '').slice(0, 7);
    const b = byMonth[ym];
    if (!b) continue;
    if (r.cond === 'Baru') b.baru += 1;
    else if (r.cond === 'Refurbish') b.refurbish += 1;
    if (r.size === 'Normal') b.normal += 1;
    else if (r.size === 'Heavy') b.heavy += 1;
  }

  return buckets;
}

export function computePareto(records, dimension = 'gallery') {
  if (!records || records.length === 0) {
    return { items: [], total: 0, vitalCount: 0, vitalSharePct: 0 };
  }

  const counts = new Map();
  for (const r of records) {
    let key;
    if (dimension === 'idler') key = `Idler ${r.idler}`;
    else if (dimension === 'cause') key = r.failure_mode || r.cause || 'Lainnya';
    else key = `G ${r.gallery}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  const total = sorted.reduce((s, [, c]) => s + c, 0);
  if (total === 0) {
    return { items: [], total: 0, vitalCount: 0, vitalSharePct: 0 };
  }

  let cum = 0;
  let reached80 = false;
  let vitalCount = 0;
  let vitalSharePct = 0;

  const items = sorted.map(([key, count]) => {
    cum += count;
    const cumPct = Math.round((cum / total) * 100);
    const isVital = !reached80;
    if (isVital) {
      vitalCount += 1;
      vitalSharePct = cumPct;
      if (cumPct >= 80) reached80 = true;
    }
    return { key, count, cumPct, isVital };
  });

  return { items, total, vitalCount, vitalSharePct };
}

export function computeGalleryHeatmap(records, findings, options = {}) {
  const { periodDays = 90, metric = 'combined', referenceDate } = options;
  const refStr = referenceDate || new Date().toISOString().slice(0, 10);

  const repCounts = new Array(TOTAL_GALLERIES + 1).fill(0);
  const posCounts = Array.from({ length: TOTAL_GALLERIES + 1 }, () => new Map());

  for (const r of records || []) {
    const g = Number(r.gallery);
    if (g < 1 || g > TOTAL_GALLERIES) continue;
    if (periodDays !== 'all' && periodDays > 0) {
      if (daysBetween(r.date, refStr) > periodDays) continue;
    }
    repCounts[g] += 1;
    const posKey = `${r.pp}|${r.idler}`;
    posCounts[g].set(posKey, (posCounts[g].get(posKey) || 0) + 1);
  }

  const openFindingCounts = new Array(TOTAL_GALLERIES + 1).fill(0);
  const urgentCounts = new Array(TOTAL_GALLERIES + 1).fill(0);
  for (const f of findings || []) {
    if (f.status !== 'Open') continue;
    const g = Number(f.gallery);
    if (g < 1 || g > TOTAL_GALLERIES) continue;
    openFindingCounts[g] += 1;
    if (f.priority === 'Segera Ganti') urgentCounts[g] += 1;
  }

  const counts = { ok: 0, moderate: 0, warn: 0, critical: 0 };
  const cells = [];

  for (let g = 1; g <= TOTAL_GALLERIES; g++) {
    const repCount = repCounts[g];
    const openFindingsCount = openFindingCounts[g];
    const urgentCount = urgentCounts[g];
    let maxSameIdlerCount = 0;
    for (const v of posCounts[g].values()) {
      if (v > maxSameIdlerCount) maxSameIdlerCount = v;
    }

    const isHotspot = repCount >= 3 || maxSameIdlerCount >= 2;
    let status = 'ok';
    if (metric === 'findings') {
      if (urgentCount > 0) status = 'critical';
      else if (openFindingsCount > 0) status = 'warn';
    } else if (metric === 'frequency') {
      if (isHotspot) status = 'critical';
      else if (repCount >= 1) status = 'moderate';
    } else {
      if (urgentCount > 0 || isHotspot) status = 'critical';
      else if (openFindingsCount > 0) status = 'warn';
      else if (repCount >= 1) status = 'moderate';
    }

    counts[status] += 1;
    cells.push({
      gallery: g,
      status,
      repCount,
      openFindingsCount,
      urgentCount,
      maxSameIdlerCount
    });
  }

  return { cells, counts };
}

export function validateReplacementInput(input) {
  const errors = [];
  const g = Number(input.gallery);
  const pp = Number(input.pp);
  const idler = Number(input.idler);

  if (!Number.isInteger(g) || g < 1 || g > TOTAL_GALLERIES) {
    errors.push(`Gallery harus antara 1 dan ${TOTAL_GALLERIES}`);
  }
  if (!Number.isInteger(pp) || pp < 1 || pp > TOTAL_PPS) {
    errors.push(`Partition Plate harus antara 1 dan ${TOTAL_PPS}`);
  }
  if (!Number.isInteger(idler) || idler < 1 || idler > 12) {
    errors.push('Idler harus antara 1 dan 12');
  }
  if (input.size !== 'Normal' && input.size !== 'Heavy') {
    errors.push('Ukuran harus Normal atau Heavy');
  }
  if (input.cond !== 'Baru' && input.cond !== 'Refurbish') {
    errors.push('Kondisi harus Baru atau Refurbish');
  }
  if (!input.date || !/^\d{4}-\d{2}-\d{2}$/.test(String(input.date))) {
    errors.push('Tanggal tidak valid');
  }

  return { valid: errors.length === 0, errors };
}

export function sortRecordsDesc(records) {
  return [...(records || [])].sort((a, b) => {
    const dateCmp = String(b.date || '').localeCompare(String(a.date || ''));
    if (dateCmp !== 0) return dateCmp;
    return String(b.created_at || '').localeCompare(String(a.created_at || ''));
  });
}

export function getLatestForPosition(records, gallery, pp, idler) {
  const matches = (records || []).filter(
    r => Number(r.gallery) === Number(gallery) && Number(r.pp) === Number(pp) && Number(r.idler) === Number(idler)
  );
  return sortRecordsDesc(matches)[0] || null;
}

function escapeCsvCell(val) {
  let s = String(val === null || val === undefined ? '' : val);
  if (/^[=+\-@\t\r]/.test(s)) {
    s = "'" + s;
  }
  return `"${s.replace(/"/g, '""')}"`;
}

export function buildCsvExport(records) {
  const headers = [
    'Tanggal',
    'Gallery',
    'Partition_Plate',
    'Idler',
    'Ukuran_Terpasang',
    'Kondisi_Terpasang',
    'Ukuran_Lama',
    'Kondisi_Lama',
    'Umur_Pakai_Hari',
    'Penyebab_Kerusakan',
    'Status_Roller_Lama',
    'Selisih_Stok',
    'Teknisi',
    'Catatan'
  ];

  const rows = (records || []).map(r => [
    r.date,
    `G ${r.gallery}`,
    `PP ${r.pp}`,
    r.idler,
    r.size,
    r.cond,
    r.prev_size || '',
    r.prev_cond || '',
    r.life_days === null || r.life_days === undefined ? '' : r.life_days,
    r.failure_mode || '',
    r.old_fate || '',
    r.stock_discrepancy ? 'Ya' : 'Tidak',
    r.tech || '',
    r.note || ''
  ]);

  return '\uFEFF' + [headers, ...rows].map(row => row.map(escapeCsvCell).join(',')).join('\r\n');
}
