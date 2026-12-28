import { DEFAULT_SETTINGS } from './config.js';

const PREFIX = 'tc_idler_v1_';

function generateTxId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tx-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createStorage(backend = typeof window !== 'undefined' ? window.localStorage : null, options = {}) {
  const defaultGasUrl = options.defaultGasUrl !== undefined ? options.defaultGasUrl : (DEFAULT_SETTINGS.gas_url || '');
  function readJson(key, fallback) {
    if (!backend) return fallback;
    try {
      const raw = backend.getItem(PREFIX + key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJson(key, value) {
    if (!backend) return;
    backend.setItem(PREFIX + key, JSON.stringify(value));
  }

  return {
    createTxId: generateTxId,
    loadSession: () => readJson('session', null),
    saveSession: (session) => writeJson('session', session),
    clearSession: () => backend && backend.removeItem(PREFIX + 'session'),

    loadSnapshot: () => readJson('snapshot', null),
    saveSnapshot: (snapshot) => writeJson('snapshot', snapshot),

    getPendingQueue: () => readJson('queue', []),
    enqueueTx: (tx) => {
      const queue = readJson('queue', []);
      const client_tx_id = tx.client_tx_id || (tx.payload && tx.payload.client_tx_id) || generateTxId();
      const entry = {
        ...tx,
        client_tx_id,
        queued_at: new Date().toISOString(),
        payload: {
          ...(tx.payload || {}),
          client_tx_id,
          fromOffline: true
        }
      };
      queue.push(entry);
      writeJson('queue', queue);
      return entry;
    },
    removeTx: (clientTxId) => {
      const queue = readJson('queue', []).filter(item => item.client_tx_id !== clientTxId);
      writeJson('queue', queue);
      return queue;
    },

    loadGasUrl: () => {
      if (!backend) return defaultGasUrl;
      const saved = backend.getItem(PREFIX + 'gas_url');
      return saved !== null ? saved : defaultGasUrl;
    },
    saveGasUrl: (url) => {
      if (!backend) return;
      backend.setItem(PREFIX + 'gas_url', String(url || '').trim());
    }
  };
}

export const defaultStorage = createStorage();
