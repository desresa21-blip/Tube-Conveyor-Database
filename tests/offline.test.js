import { test, assertEqual, assertTrue } from './assert.js';
import { createStorage } from '../src/storage.js';
import { createApiClient } from '../src/api.js';

function makeMemoryBackend() {
  const map = new Map();
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k)
  };
}

test('idempotent client_tx_id replay does not duplicate replacement or double-deduct stock', async () => {
  const storage = createStorage(makeMemoryBackend());
  const api = createApiClient({ getGasUrl: () => '', storage });
  const initial = await api.fetchState();
  const startQty = initial.stock['Normal|Baru'];
  const startCount = initial.records.length;

  const payload = {
    client_tx_id: 'tx-dup-001',
    date: '2026-12-16',
    gallery: 15,
    pp: 2,
    idler: 5,
    size: 'Normal',
    cond: 'Baru',
    failure_mode: 'Bearing Macet/Noise',
    old_fate: 'Scrap',
    tech: 'Rizal S.',
    note: 'Uji idempoten'
  };

  await api.submitReplacement(payload);
  await api.submitReplacement(payload);

  const after = await api.fetchState();
  assertEqual(after.records.length, startCount + 1);
  assertEqual(after.stock['Normal|Baru'], startQty - 1);
});

test('offline replacement at zero stock records stock_discrepancy and allows negative balance', async () => {
  const storage = createStorage(makeMemoryBackend());
  const api = createApiClient({ getGasUrl: () => '', storage });
  const st = await api.fetchState();
  const currentHeavyRefurb = st.stock['Heavy|Refurbish'];
  await api.adjustStock({ category: 'Heavy|Refurbish', delta: -currentHeavyRefurb, note: 'Habiskan stok', actor: 'Admin' });

  const tx = storage.enqueueTx({
    type: 'replace',
    payload: {
      date: '2026-12-16',
      gallery: 33,
      pp: 4,
      idler: 10,
      size: 'Heavy',
      cond: 'Refurbish',
      failure_mode: 'Seal Bocor',
      old_fate: 'Antrean Refurbish',
      tech: 'Rizal S.',
      note: 'Pasang darurat offline',
      fromOffline: true
    }
  });
  assertTrue(Boolean(tx.client_tx_id), 'enqueueTx assigns client_tx_id');

  const syncRes = await api.syncQueue(true);
  assertEqual(syncRes.syncedCount, 1);
  assertEqual(storage.getPendingQueue().length, 0);

  const after = await api.fetchState();
  assertEqual(after.stock['Heavy|Refurbish'], -1);
  const saved = after.records.find(r => r.client_tx_id === tx.client_tx_id);
  assertTrue(Boolean(saved), 'Offline record saved');
  assertEqual(saved.stock_discrepancy, true);
});

test('admin edit changing size, cond, and old_fate recalculates net stock and refurb queue', async () => {
  const storage = createStorage(makeMemoryBackend());
  const api = createApiClient({ getGasUrl: () => '', storage });
  const before = await api.fetchState();
  const target = before.records[0]; // Normal, Refurbish, Antrean Refurbish
  const normRefBefore = before.stock['Normal|Refurbish'];
  const hvyBaruBefore = before.stock['Heavy|Baru'];
  const qNormBefore = before.refurbQueue.Normal;

  await api.updateReplacement(target.id, {
    size: 'Heavy',
    cond: 'Baru',
    old_fate: 'Scrap'
  }, 'Admin');

  const after = await api.fetchState();
  assertEqual(after.stock['Normal|Refurbish'], normRefBefore + 1);
  assertEqual(after.stock['Heavy|Baru'], hvyBaruBefore - 1);
  assertEqual(after.refurbQueue.Normal, qNormBefore - 1);
});

test('login routes technician and admin roles accurately and rejects bad credentials', async () => {
  const storage = createStorage(makeMemoryBackend());
  const api = createApiClient({ getGasUrl: () => '', storage });

  const techRes = await api.login({ username: 'rizal.tech', password: '123456' });
  assertEqual(techRes.user.role, 'tech');

  const adminRes = await api.login({ username: 'admin.si', password: 'admin123' });
  assertEqual(adminRes.user.role, 'admin');

  let threw = false;
  try {
    await api.login({ username: 'admin.si', password: 'wrong' });
  } catch {
    threw = true;
  }
  assertTrue(threw, 'Wrong password must reject login');
});

test('editing unrelated field on Antrean Refurbish record when queue is 0 does not fabricate phantom +1', async () => {
  const storage = createStorage(makeMemoryBackend());
  const api = createApiClient({ getGasUrl: () => '', storage });
  const before = await api.fetchState();
  const target = before.records.find(r => r.old_fate === 'Antrean Refurbish' && r.size === 'Normal');
  // Drain Normal refurb queue completely to 0
  await api.convertRefurbQueue({ size: 'Normal', qty: before.refurbQueue.Normal, actor: 'Admin' });
  const drained = await api.fetchState();
  assertEqual(drained.refurbQueue.Normal, 0);

  await api.updateReplacement(target.id, { note: 'Catatan dikoreksi' }, 'Admin');
  const after = await api.fetchState();
  assertEqual(after.refurbQueue.Normal, 0);
});

test('post-commit network drop on submit reuses same client_tx_id on offline sync retry', async () => {
  const storage = createStorage(makeMemoryBackend());
  const seenIds = [];
  let failSecondCall = false;

  const mockServerState = (await createApiClient({ getGasUrl: () => '', storage: createStorage(makeMemoryBackend()) }).fetchState());
  // Simulate GAS fetch where server commits first request, drops response, then receives queued retry
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    if (body.action === 'replace') {
      seenIds.push(body.payload.client_tx_id);
      if (seenIds.length === 1) {
        // Server commits, then network drops before client gets response
        mockServerState.processed_tx_ids.push(body.payload.client_tx_id);
        throw new Error('Network dropped after commit');
      }
      const dup = mockServerState.processed_tx_ids.includes(body.payload.client_tx_id);
      return {
        json: async () => ({ ok: true, deduplicated: dup, state: mockServerState })
      };
    }
    return { json: async () => ({ ok: true, state: mockServerState }) };
  };

  const api = createApiClient({ getGasUrl: () => 'https://example.invalid/exec', storage, fetchImpl });
  const txId = storage.createTxId();
  const payload = {
    client_tx_id: txId,
    date: '2026-12-16',
    gallery: 10,
    pp: 1,
    idler: 2,
    size: 'Normal',
    cond: 'Baru',
    failure_mode: 'Preventive',
    old_fate: 'Scrap',
    tech: 'Rizal S.',
    note: 'Drop test'
  };

  try {
    await api.submitReplacement(payload);
  } catch {
    storage.enqueueTx({ type: 'replace', payload });
  }
  const syncRes = await api.syncQueue(true);
  assertEqual(syncRes.syncedCount, 1);
  assertEqual(seenIds.length, 2);
  assertEqual(seenIds[0], seenIds[1]);
});

test('partial syncQueue failure keeps failed item in queue and returns error summary without throwing', async () => {
  const storage = createStorage(makeMemoryBackend());
  let calls = 0;
  const fetchImpl = async () => {
    calls++;
    if (calls === 2) throw new Error('Timeout on 2nd item');
    return { json: async () => ({ ok: true, state: { records: [], findings: [], stock: {}, stockMin: {}, refurbQueue: {}, stockLogs: [], settings: {}, users: [] } }) };
  };
  const api = createApiClient({ getGasUrl: () => 'https://example.invalid/exec', storage, fetchImpl });

  storage.enqueueTx({ type: 'finding', payload: { date: '2026-12-16', gallery: 1, pp: 1, idler: 1 } });
  storage.enqueueTx({ type: 'finding', payload: { date: '2026-12-16', gallery: 2, pp: 1, idler: 1 } });

  const res = await api.syncQueue(true);
  assertEqual(res.syncedCount, 1);
  assertEqual(res.remaining, 1);
  assertTrue(Boolean(res.error), 'syncQueue should report error string on partial failure');
});

test('storage.loadGasUrl falls back to defaultGasUrl when unset and respects explicit empty override', () => {
  const backend = makeMemoryBackend();
  const s = createStorage(backend, { defaultGasUrl: 'https://example.invalid/gas' });
  assertEqual(s.loadGasUrl(), 'https://example.invalid/gas');
  s.saveGasUrl('');
  assertEqual(s.loadGasUrl(), '');
  s.saveGasUrl('https://other.invalid/gas');
  assertEqual(s.loadGasUrl(), 'https://other.invalid/gas');
});
