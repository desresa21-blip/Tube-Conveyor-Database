import { DEFAULT_SETTINGS } from './config.js';
import { recomputePositionLifecycles } from './domain.js';

function createInitialDemoState() {
  const rawRecords = [
    { id: 'r1', client_tx_id: 'seed-1', created_at: '2026-12-08T09:00:00Z', date: '2026-12-08', gallery: 15, pp: 1, idler: 11, size: 'Normal', cond: 'Refurbish', failure_mode: 'Bearing Macet/Noise', old_fate: 'Antrean Refurbish', tech: 'Rizal S.', note: 'Sisi barat bc bawah bunyi', stock_discrepancy: false },
    { id: 'r2', client_tx_id: 'seed-2', created_at: '2026-12-02T10:00:00Z', date: '2026-12-02', gallery: 15, pp: 3, idler: 10, size: 'Heavy', cond: 'Baru', failure_mode: 'Bearing Macet/Noise', old_fate: 'Antrean Refurbish', tech: 'Andi P.', note: 'Bearing macet total', stock_discrepancy: false },
    { id: 'r3', client_tx_id: 'seed-3', created_at: '2026-11-20T11:00:00Z', date: '2026-11-20', gallery: 15, pp: 8, idler: 4, size: 'Heavy', cond: 'Refurbish', failure_mode: 'Seal Bocor', old_fate: 'Scrap', tech: 'Rizal S.', note: 'Seal aus debu', stock_discrepancy: false },
    { id: 'r4', client_tx_id: 'seed-4', created_at: '2026-11-12T08:00:00Z', date: '2026-11-12', gallery: 84, pp: 2, idler: 11, size: 'Normal', cond: 'Baru', failure_mode: 'Shell/Rubber Aus', old_fate: 'Antrean Refurbish', tech: 'Dedi K.', note: 'Aus sisi luar', stock_discrepancy: false },
    { id: 'r5', client_tx_id: 'seed-5', created_at: '2026-11-05T14:00:00Z', date: '2026-11-05', gallery: 84, pp: 5, idler: 11, size: 'Normal', cond: 'Refurbish', failure_mode: 'Shell/Rubber Aus', old_fate: 'Scrap', tech: 'Andi P.', note: 'Shell tipis', stock_discrepancy: false },
    { id: 'r6', client_tx_id: 'seed-6', created_at: '2026-10-15T08:30:00Z', date: '2026-10-15', gallery: 15, pp: 1, idler: 1, size: 'Normal', cond: 'Baru', failure_mode: 'Preventive', old_fate: 'Antrean Refurbish', tech: 'Andi P.', note: 'Ganti preventif', stock_discrepancy: false },
    { id: 'r7', client_tx_id: 'seed-7', created_at: '2026-09-05T09:15:00Z', date: '2026-09-05', gallery: 15, pp: 1, idler: 11, size: 'Normal', cond: 'Refurbish', failure_mode: 'Bearing Macet/Noise', old_fate: 'Scrap', tech: 'Rizal S.', note: 'Roller bergetar', stock_discrepancy: false },
    { id: 'r8', client_tx_id: 'seed-8', created_at: '2026-08-18T13:00:00Z', date: '2026-08-18', gallery: 210, pp: 10, idler: 8, size: 'Normal', cond: 'Baru', failure_mode: 'Shell/Rubber Aus', old_fate: 'Scrap', tech: 'Dedi K.', note: 'Aus sisi luar', stock_discrepancy: false },
    { id: 'r9', client_tx_id: 'seed-9', created_at: '2026-06-20T09:00:00Z', date: '2026-06-20', gallery: 15, pp: 3, idler: 10, size: 'Heavy', cond: 'Baru', failure_mode: 'Bearing Macet/Noise', old_fate: 'Antrean Refurbish', tech: 'Andi P.', note: 'Penggantian berkala', stock_discrepancy: false },
    { id: 'r10', client_tx_id: 'seed-10', created_at: '2026-06-09T09:00:00Z', date: '2026-06-09', gallery: 15, pp: 1, idler: 11, size: 'Normal', cond: 'Baru', failure_mode: 'Bearing Macet/Noise', old_fate: 'Antrean Refurbish', tech: 'Rizal S.', note: 'Bearing kasar', stock_discrepancy: false }
  ];

  return {
    mode: 'demo',
    users: [
      { username: 'rizal.tech', pass: '123456', full_name: 'Rizal S.', role: 'tech', active: true },
      { username: 'andi.tech', pass: '123456', full_name: 'Andi P.', role: 'tech', active: true },
      { username: 'admin.si', pass: 'admin123', full_name: 'SI / Mech Engineer', role: 'admin', active: true }
    ],
    records: recomputePositionLifecycles(rawRecords),
    findings: [
      { id: 'f1', client_tx_id: 'seed-f1', created_at: '2026-12-09T10:00:00Z', date: '2026-12-09', gallery: 15, pp: 4, idler: 9, symptom: 'Abnormal Noise', priority: 'Segera Ganti', status: 'Open', resolved_replacement_id: '', tech: 'Rizal S.', note: 'Bunyi kasar sisi barat' },
      { id: 'f2', client_tx_id: 'seed-f2', created_at: '2026-12-09T11:00:00Z', date: '2026-12-09', gallery: 42, pp: 7, idler: 4, symptom: 'Panas / Seret', priority: 'Pantau', status: 'Open', resolved_replacement_id: '', tech: 'Dedi K.', note: 'Putaran berat' },
      { id: 'f3', client_tx_id: 'seed-f3', created_at: '2026-12-07T15:00:00Z', date: '2026-12-07', gallery: 188, pp: 2, idler: 10, symptom: 'Aus / Getar', priority: 'Segera Ganti', status: 'Open', resolved_replacement_id: '', tech: 'Andi P.', note: 'Rubber mulai terkelupas' }
    ],
    stock: {
      'Normal|Baru': 14,
      'Normal|Refurbish': 8,
      'Heavy|Baru': 7,
      'Heavy|Refurbish': 3
    },
    stockMin: {
      'Normal|Baru': 6,
      'Normal|Refurbish': 5,
      'Heavy|Baru': 4,
      'Heavy|Refurbish': 4
    },
    refurbQueue: { Normal: 4, Heavy: 2 },
    stockLogs: [
      { id: 'sl1', date: '2026-12-08', category: 'Normal|Refurbish', delta: -1, ref_type: 'Replacement', note: 'G 15 · PP 1 · Idler 11', actor: 'Rizal S.' },
      { id: 'sl2', date: '2026-12-05', category: 'Heavy|Baru', delta: 6, ref_type: 'Purchase', note: 'Kedatangan PO-2026-118', actor: 'SI / Mech Engineer' },
      { id: 'sl3', date: '2026-12-03', category: 'Normal|Refurbish', delta: 10, ref_type: 'Refurb_Done', note: 'Selesai refurbish workshop', actor: 'SI / Mech Engineer' },
      { id: 'sl4', date: '2026-12-02', category: 'Heavy|Baru', delta: -1, ref_type: 'Replacement', note: 'G 15 · PP 3 · Idler 10', actor: 'Andi P.' }
    ],
    settings: { ...DEFAULT_SETTINGS },
    processed_tx_ids: ['seed-1', 'seed-2', 'seed-3', 'seed-4', 'seed-5', 'seed-6', 'seed-7', 'seed-8', 'seed-9', 'seed-10', 'seed-f1', 'seed-f2', 'seed-f3']
  };
}

export function createApiClient({ getGasUrl, storage, fetchImpl = typeof fetch === 'function' ? fetch.bind(window) : null }) {
  function getLocalState() {
    let snap = storage.loadSnapshot();
    if (!snap) {
      snap = createInitialDemoState();
      storage.saveSnapshot(snap);
    }
    return snap;
  }

  function saveLocalState(snap) {
    snap.records = recomputePositionLifecycles(snap.records || []);
    storage.saveSnapshot(snap);
    return snap;
  }

  function currentToken() {
    const sess = storage.loadSession && storage.loadSession();
    return (sess && sess.token) || '';
  }

  async function postGas(action, body) {
    const url = (getGasUrl && getGasUrl()) || '';
    if (!url) return null;
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, token: currentToken(), ...body })
    });
    const data = await res.json();
    if (!data.ok) {
      throw new Error(data.error || 'Gagal memproses permintaan ke Google Drive');
    }
    if (data.state) {
      data.state.mode = 'gas';
      data.state.records = recomputePositionLifecycles(data.state.records || []);
      storage.saveSnapshot(data.state);
    }
    return data;
  }

  let syncInFlight = false;

  return {
    async login({ username, password }) {
      const url = (getGasUrl && getGasUrl()) || '';
      const uname = String(username || '').trim().toLowerCase();
      const pass = String(password || '');

      if (url) {
        const res = await postGas('login', { username: uname, password: pass });
        return { user: { ...res.user, token: res.token || '' } };
      }

      const snap = getLocalState();
      const found = (snap.users || []).find(
        u => u.username.toLowerCase() === uname && u.pass === pass && u.active !== false
      );
      if (!found) {
        throw new Error('Username atau password salah, atau akun tidak aktif.');
      }
      return {
        user: { username: found.username, full_name: found.full_name, role: found.role, token: 'demo-token' }
      };
    },

    async fetchState() {
      const url = (getGasUrl && getGasUrl()) || '';
      if (url) {
        const sep = url.includes('?') ? '&' : '?';
        const tok = encodeURIComponent(currentToken());
        const res = await fetchImpl(`${url}${sep}action=state&token=${tok}`);
        const data = await res.json();
        if (!data.ok) throw new Error(data.error || 'Gagal mengambil data dari Google Drive');
        data.state.mode = 'gas';
        data.state.records = recomputePositionLifecycles(data.state.records || []);
        storage.saveSnapshot(data.state);
        return data.state;
      }
      const snap = getLocalState();
      snap.mode = 'demo';
      return snap;
    },

    async submitReplacement(payload) {
      const url = (getGasUrl && getGasUrl()) || '';
      if (url) {
        const res = await postGas('replace', { payload });
        return res;
      }

      const snap = getLocalState();
      const txId = payload.client_tx_id || `tx-${Date.now()}`;
      if (snap.processed_tx_ids.includes(txId)) {
        return { ok: true, deduplicated: true, state: snap };
      }

      const key = `${payload.size}|${payload.cond}`;
      const currentQty = Number(snap.stock[key] || 0);
      const isDiscrepancy = currentQty <= 0;

      const newRec = {
        id: 'r-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        client_tx_id: txId,
        created_at: new Date().toISOString(),
        date: payload.date,
        gallery: Number(payload.gallery),
        pp: Number(payload.pp),
        idler: Number(payload.idler),
        size: payload.size,
        cond: payload.cond,
        failure_mode: payload.failure_mode || 'Preventive',
        old_fate: payload.old_fate || 'Scrap',
        tech: payload.tech || 'Teknisi',
        note: payload.note || '-',
        stock_discrepancy: isDiscrepancy,
        updated_at: new Date().toISOString()
      };

      snap.records.unshift(newRec);
      snap.stock[key] = currentQty - 1;
      if (newRec.old_fate === 'Antrean Refurbish') {
        snap.refurbQueue[newRec.size] = Number(snap.refurbQueue[newRec.size] || 0) + 1;
      }
      snap.stockLogs.unshift({
        id: 'sl-' + Date.now(),
        date: newRec.date,
        category: key,
        delta: -1,
        ref_type: 'Replacement',
        note: `G ${newRec.gallery} · PP ${newRec.pp} · Idler ${newRec.idler}${isDiscrepancy ? ' (Selisih Stok)' : ''}`,
        actor: newRec.tech
      });

      for (const f of snap.findings) {
        if (f.status === 'Open' && f.gallery === newRec.gallery && f.pp === newRec.pp && f.idler === newRec.idler) {
          f.status = 'Selesai';
          f.resolved_replacement_id = newRec.id;
        }
      }

      snap.processed_tx_ids.push(txId);
      saveLocalState(snap);
      return { ok: true, record: newRec, state: snap };
    },

    async submitFinding(payload) {
      const url = (getGasUrl && getGasUrl()) || '';
      if (url) {
        return await postGas('finding', { payload });
      }

      const snap = getLocalState();
      const txId = payload.client_tx_id || `tx-f-${Date.now()}`;
      if (snap.processed_tx_ids.includes(txId)) {
        return { ok: true, deduplicated: true, state: snap };
      }

      const item = {
        id: 'f-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        client_tx_id: txId,
        created_at: new Date().toISOString(),
        date: payload.date,
        gallery: Number(payload.gallery),
        pp: Number(payload.pp),
        idler: Number(payload.idler),
        symptom: payload.symptom || 'Abnormal Noise',
        priority: payload.priority || 'Pantau',
        status: 'Open',
        resolved_replacement_id: '',
        tech: payload.tech || 'Teknisi',
        note: payload.note || '-'
      };

      snap.findings.unshift(item);
      snap.processed_tx_ids.push(txId);
      saveLocalState(snap);
      return { ok: true, finding: item, state: snap };
    },

    async updateReplacement(id, patch, actor = 'Admin') {
      const url = (getGasUrl && getGasUrl()) || '';
      if (url) {
        return await postGas('updateReplacement', { id, patch, actor });
      }

      const snap = getLocalState();
      const idx = snap.records.findIndex(r => r.id === id);
      if (idx === -1) throw new Error('Data penggantian tidak ditemukan');

      const oldRec = snap.records[idx];
      const nextRec = {
        ...oldRec,
        ...patch,
        gallery: Number(patch.gallery ?? oldRec.gallery),
        pp: Number(patch.pp ?? oldRec.pp),
        idler: Number(patch.idler ?? oldRec.idler),
        updated_at: new Date().toISOString()
      };

      const oldKey = `${oldRec.size}|${oldRec.cond}`;
      const newKey = `${nextRec.size}|${nextRec.cond}`;
      if (oldKey !== newKey) {
        snap.stock[oldKey] = Number(snap.stock[oldKey] || 0) + 1;
        const nextStockAfter = Number(snap.stock[newKey] || 0) - 1;
        snap.stock[newKey] = nextStockAfter;
        nextRec.stock_discrepancy = nextStockAfter < 0;
        snap.stockLogs.unshift({
          id: 'sl-' + Date.now() + '-a',
          date: nextRec.date,
          category: oldKey,
          delta: 1,
          ref_type: 'Adjustment',
          note: `Koreksi edit (kembalikan) G ${nextRec.gallery} · PP ${nextRec.pp} · Idler ${nextRec.idler}`,
          actor
        });
        snap.stockLogs.unshift({
          id: 'sl-' + Date.now() + '-b',
          date: nextRec.date,
          category: newKey,
          delta: -1,
          ref_type: 'Adjustment',
          note: `Koreksi edit (pakai) G ${nextRec.gallery} · PP ${nextRec.pp} · Idler ${nextRec.idler}`,
          actor
        });
      }

      if (oldRec.old_fate !== nextRec.old_fate || oldRec.size !== nextRec.size) {
        if (oldRec.old_fate === 'Antrean Refurbish') {
          snap.refurbQueue[oldRec.size] = Math.max(0, Number(snap.refurbQueue[oldRec.size] || 0) - 1);
        }
        if (nextRec.old_fate === 'Antrean Refurbish') {
          snap.refurbQueue[nextRec.size] = Number(snap.refurbQueue[nextRec.size] || 0) + 1;
        }
      }

      snap.records[idx] = nextRec;
      saveLocalState(snap);
      return { ok: true, state: snap };
    },

    async deleteReplacement(id, actor = 'Admin') {
      const url = (getGasUrl && getGasUrl()) || '';
      if (url) {
        return await postGas('deleteReplacement', { id, actor });
      }

      const snap = getLocalState();
      const target = snap.records.find(r => r.id === id);
      if (!target) throw new Error('Data penggantian tidak ditemukan');

      const key = `${target.size}|${target.cond}`;
      snap.stock[key] = Number(snap.stock[key] || 0) + 1;
      if (target.old_fate === 'Antrean Refurbish') {
        snap.refurbQueue[target.size] = Math.max(0, Number(snap.refurbQueue[target.size] || 0) - 1);
      }
      snap.stockLogs.unshift({
        id: 'sl-' + Date.now(),
        date: new Date().toISOString().slice(0, 10),
        category: key,
        delta: 1,
        ref_type: 'Adjustment',
        note: `Hapus log G ${target.gallery} · PP ${target.pp} · Idler ${target.idler}`,
        actor
      });

      snap.records = snap.records.filter(r => r.id !== id);
      saveLocalState(snap);
      return { ok: true, state: snap };
    },

    async adjustStock({ category, delta, note = 'Penyesuaian Admin', actor = 'Admin' }) {
      const url = (getGasUrl && getGasUrl()) || '';
      if (url) {
        return await postGas('adjustStock', { category, delta, note, actor });
      }

      const snap = getLocalState();
      const numDelta = Number(delta) || 0;
      snap.stock[category] = Number(snap.stock[category] || 0) + numDelta;
      snap.stockLogs.unshift({
        id: 'sl-' + Date.now(),
        date: new Date().toISOString().slice(0, 10),
        category,
        delta: numDelta,
        ref_type: numDelta > 0 ? 'Purchase' : 'Adjustment',
        note,
        actor
      });
      saveLocalState(snap);
      return { ok: true, state: snap };
    },

    async convertRefurbQueue({ size, qty = 1, actor = 'Admin' }) {
      const url = (getGasUrl && getGasUrl()) || '';
      if (url) {
        return await postGas('convertRefurb', { size, qty, actor });
      }

      const snap = getLocalState();
      const avail = Number(snap.refurbQueue[size] || 0);
      const moved = Math.min(avail, Math.max(0, Number(qty) || 1));
      if (moved <= 0) return { ok: true, state: snap };

      snap.refurbQueue[size] = avail - moved;
      const cat = `${size}|Refurbish`;
      snap.stock[cat] = Number(snap.stock[cat] || 0) + moved;
      snap.stockLogs.unshift({
        id: 'sl-' + Date.now(),
        date: new Date().toISOString().slice(0, 10),
        category: cat,
        delta: moved,
        ref_type: 'Refurb_Done',
        note: `Konversi ${moved} pcs dari antrean refurbish`,
        actor
      });
      saveLocalState(snap);
      return { ok: true, state: snap };
    },

    async importBaselineCsv(rows, actor = 'Admin') {
      const url = (getGasUrl && getGasUrl()) || '';
      if (url) {
        return await postGas('importBaseline', { rows, actor });
      }

      const snap = getLocalState();
      const now = new Date().toISOString();
      let imported = 0;
      for (const row of rows || []) {
        if (!row.date || !row.gallery || !row.pp || !row.idler) continue;
        snap.records.push({
          id: 'base-' + Date.now() + '-' + imported,
          client_tx_id: `base-${row.date}-${row.gallery}-${row.pp}-${row.idler}-${imported}`,
          created_at: now,
          date: row.date,
          gallery: Number(row.gallery),
          pp: Number(row.pp),
          idler: Number(row.idler),
          size: row.size === 'Heavy' ? 'Heavy' : 'Normal',
          cond: row.cond === 'Refurbish' ? 'Refurbish' : 'Baru',
          failure_mode: 'Baseline Awal',
          old_fate: 'Scrap',
          tech: actor,
          note: row.note || 'Import baseline',
          stock_discrepancy: false
        });
        imported++;
      }
      saveLocalState(snap);
      return { ok: true, imported, state: snap };
    },

    async updateSettings(patch) {
      const url = (getGasUrl && getGasUrl()) || '';
      if (url) {
        return await postGas('updateSettings', { patch });
      }
      const snap = getLocalState();
      snap.settings = { ...snap.settings, ...patch };
      saveLocalState(snap);
      return { ok: true, state: snap };
    },

    async saveUser(userObj) {
      const url = (getGasUrl && getGasUrl()) || '';
      if (url) {
        return await postGas('saveUser', { user: userObj });
      }
      const snap = getLocalState();
      const idx = snap.users.findIndex(u => u.username.toLowerCase() === userObj.username.toLowerCase());
      if (idx >= 0) snap.users[idx] = { ...snap.users[idx], ...userObj };
      else snap.users.push({ ...userObj, active: true });
      saveLocalState(snap);
      return { ok: true, state: snap };
    },

    async syncQueue(isOnline = true) {
      if (!isOnline || syncInFlight) {
        return { syncedCount: 0, remaining: storage.getPendingQueue().length, error: null };
      }
      syncInFlight = true;
      const queue = storage.getPendingQueue();
      let syncedCount = 0;
      let error = null;

      try {
        for (const item of queue) {
          try {
            if (item.type === 'replace') {
              await this.submitReplacement(item.payload);
            } else if (item.type === 'finding') {
              await this.submitFinding(item.payload);
            }
            storage.removeTx(item.client_tx_id);
            syncedCount++;
          } catch (err) {
            error = err && err.message ? err.message : String(err);
            break;
          }
        }
      } finally {
        syncInFlight = false;
      }

      return { syncedCount, remaining: storage.getPendingQueue().length, error };
    }
  };
}
