import { defaultStorage } from './storage.js';
import { createApiClient } from './api.js';
import { validateReplacementInput } from './domain.js';
import { createTechView } from './ui-tech.js';
import { createAdminView } from './ui-admin.js';

function esc(str) {
  return String(str || '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

const api = createApiClient({
  getGasUrl: () => defaultStorage.loadGasUrl(),
  storage: defaultStorage
});

let appState = null;
let currentUser = defaultStorage.loadSession();
let activeView = 'tech';
let pendingConfirmFn = null;
let editingRecordId = null;

const el = {
  viewLogin: document.getElementById('view-login'),
  appShell: document.getElementById('app-shell'),
  loginForm: document.getElementById('login-form'),
  loginUser: document.getElementById('login-username'),
  loginPass: document.getElementById('login-password'),
  loginErr: document.getElementById('login-error'),
  loginModeBadge: document.getElementById('login-mode-badge'),
  demoQuickButtons: document.getElementById('demo-quick-buttons'),
  loginGasPanel: document.getElementById('login-gas-panel'),
  loginGasUrl: document.getElementById('login-gas-url'),
  hdrRoleBadge: document.getElementById('hdr-role-badge'),
  hdrConnBadge: document.getElementById('hdr-conn-badge'),
  hdrUserName: document.getElementById('hdr-user-name'),
  hdrSyncMode: document.getElementById('hdr-sync-mode'),
  adminViewSwitch: document.getElementById('admin-view-switch'),
  btnSwitchAdmin: document.getElementById('btn-switch-admin'),
  btnSwitchTech: document.getElementById('btn-switch-tech'),
  btnThemeToggle: document.getElementById('btn-theme-toggle'),
  offlineBar: document.getElementById('global-offline-bar'),
  offlineText: document.getElementById('global-offline-text'),
  btnSyncQueue: document.getElementById('btn-sync-queue'),
  viewTech: document.getElementById('view-tech'),
  viewAdmin: document.getElementById('view-admin'),
  confirmModal: document.getElementById('confirm-modal'),
  confirmSummary: document.getElementById('confirm-summary'),
  confirmWarning: document.getElementById('confirm-warning'),
  editModal: document.getElementById('edit-modal'),
  editForm: document.getElementById('edit-form')
};

function openConfirm({ rows, warning, onConfirm }) {
  el.confirmSummary.innerHTML = rows.map(([k, v]) => `
    <div class="summary-row">
      <span class="muted">${esc(k)}</span>
      <strong>${esc(v)}</strong>
    </div>
  `).join('');
  if (warning) {
    el.confirmWarning.textContent = warning;
    el.confirmWarning.classList.remove('hidden');
  } else {
    el.confirmWarning.classList.add('hidden');
  }
  pendingConfirmFn = onConfirm;
  el.confirmModal.classList.remove('hidden');
}

function closeConfirm() {
  el.confirmModal.classList.add('hidden');
  pendingConfirmFn = null;
}

function openEditModal(recId) {
  const rec = (appState && appState.records || []).find(r => String(r.id) === String(recId));
  if (!rec) return;
  editingRecordId = rec.id;
  document.getElementById('edit-gallery').value = rec.gallery;
  document.getElementById('edit-pp').value = rec.pp;
  document.getElementById('edit-idler').value = rec.idler;
  document.getElementById('edit-size').value = rec.size;
  document.getElementById('edit-cond').value = rec.cond;
  document.getElementById('edit-date').value = rec.date;
  document.getElementById('edit-fate').value = rec.old_fate || 'Scrap';
  document.getElementById('edit-cause').value = rec.failure_mode || '';
  document.getElementById('edit-note').value = rec.note || '';
  el.editModal.classList.remove('hidden');
}

function closeEditModal() {
  el.editModal.classList.add('hidden');
  editingRecordId = null;
}

const techView = createTechView({
  container: el.viewTech,
  getState: () => appState,
  getUser: () => currentUser,
  createTxId: () => defaultStorage.createTxId(),
  openConfirm,
  onSubmitReplace: async (payload) => {
    if (!navigator.onLine) {
      defaultStorage.enqueueTx({ type: 'replace', payload });
      updateConnectivityBanner();
      return { offline: true };
    }
    try {
      const res = await api.submitReplacement(payload);
      if (res.state) appState = res.state;
      updateConnectivityBanner();
      return { offline: false };
    } catch {
      defaultStorage.enqueueTx({ type: 'replace', payload });
      updateConnectivityBanner();
      return { offline: true };
    }
  },
  onSubmitFinding: async (payload) => {
    if (!navigator.onLine) {
      defaultStorage.enqueueTx({ type: 'finding', payload });
      updateConnectivityBanner();
      return { offline: true };
    }
    try {
      const res = await api.submitFinding(payload);
      if (res.state) appState = res.state;
      updateConnectivityBanner();
      return { offline: false };
    } catch {
      defaultStorage.enqueueTx({ type: 'finding', payload });
      updateConnectivityBanner();
      return { offline: true };
    }
  }
});

const adminView = createAdminView({
  container: el.viewAdmin,
  getState: () => appState,
  getUser: () => currentUser,
  api,
  storage: defaultStorage,
  openConfirm,
  onStateUpdated: (nextState) => {
    appState = nextState;
    renderActiveView();
  },
  onJumpToTechReplace: (loc) => {
    setActiveView('tech');
    techView.setLocation(loc);
  },
  onOpenEditModal: openEditModal
});

function setActiveView(viewName) {
  activeView = (currentUser && currentUser.role === 'admin') ? viewName : 'tech';
  el.viewTech.classList.toggle('hidden', activeView !== 'tech');
  el.viewAdmin.classList.toggle('hidden', activeView !== 'admin');
  el.btnSwitchAdmin.className = activeView === 'admin' ? 'btn btn-sm btn-primary' : 'btn btn-sm';
  el.btnSwitchTech.className = activeView === 'tech' ? 'btn btn-sm btn-primary' : 'btn btn-sm';
  renderActiveView();
}

function renderActiveView() {
  if (!appState) return;
  el.hdrSyncMode.textContent = defaultStorage.loadGasUrl() ? 'Bank Data Google Drive' : 'Mode Demo Lokal';
  if (activeView === 'admin') adminView.render();
  else techView.render();
}

function updateConnectivityBanner() {
  const online = navigator.onLine;
  const pending = defaultStorage.getPendingQueue();
  el.hdrConnBadge.textContent = online ? 'Online' : 'Offline';
  el.hdrConnBadge.className = online ? 'badge badge-ok' : 'badge badge-warn';

  if (!online || pending.length > 0) {
    el.offlineBar.classList.remove('hidden');
    if (!online) {
      el.offlineText.textContent = `Mode Offline aktif (${pending.length} antrean tersimpan di HP).`;
      el.btnSyncQueue.classList.add('hidden');
    } else {
      el.offlineText.textContent = `Sinyal tersedia: ${pending.length} data offline menunggu sinkronisasi.`;
      el.btnSyncQueue.classList.remove('hidden');
    }
  } else {
    el.offlineBar.classList.add('hidden');
  }
}

async function enterApp(user) {
  currentUser = user;
  defaultStorage.saveSession(user);
  el.viewLogin.classList.add('hidden');
  el.appShell.classList.remove('hidden');
  el.hdrUserName.textContent = user.full_name;
  el.hdrRoleBadge.textContent = user.role === 'admin' ? 'Admin SI/Engineer' : 'Teknisi Lapangan';
  el.adminViewSwitch.classList.toggle('hidden', user.role !== 'admin');

  try {
    appState = await api.fetchState();
  } catch {
    appState = defaultStorage.loadSnapshot();
  }

  updateConnectivityBanner();
  setActiveView(user.role === 'admin' ? 'admin' : 'tech');
}

function refreshLoginHints() {
  const gasUrl = defaultStorage.loadGasUrl();
  el.loginGasUrl.value = gasUrl;
  el.loginModeBadge.textContent = gasUrl ? 'Terhubung ke Google Drive (Apps Script)' : 'Mode Demo Lokal (Belum Terhubung GAS)';
  el.demoQuickButtons.classList.toggle('hidden', Boolean(gasUrl));
}

// Event Listeners
el.loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  el.loginErr.classList.add('hidden');
  try {
    const res = await api.login({
      username: el.loginUser.value,
      password: el.loginPass.value
    });
    await enterApp(res.user);
  } catch (err) {
    el.loginErr.textContent = err.message || 'Gagal masuk';
    el.loginErr.classList.remove('hidden');
  }
});

document.getElementById('btn-demo-tech').addEventListener('click', async () => {
  const res = await api.login({ username: 'rizal.tech', password: '123456' });
  await enterApp(res.user);
});

document.getElementById('btn-demo-admin').addEventListener('click', async () => {
  const res = await api.login({ username: 'admin.si', password: 'admin123' });
  await enterApp(res.user);
});

document.getElementById('btn-toggle-gas-setup').addEventListener('click', () => {
  el.loginGasPanel.classList.toggle('hidden');
});

document.getElementById('btn-save-login-gas').addEventListener('click', () => {
  defaultStorage.saveGasUrl(el.loginGasUrl.value.trim());
  refreshLoginHints();
});

document.getElementById('btn-logout').addEventListener('click', () => {
  defaultStorage.clearSession();
  currentUser = null;
  el.appShell.classList.add('hidden');
  el.viewLogin.classList.remove('hidden');
  refreshLoginHints();
});

el.btnSwitchAdmin.addEventListener('click', () => setActiveView('admin'));
el.btnSwitchTech.addEventListener('click', () => setActiveView('tech'));

el.btnThemeToggle.addEventListener('click', () => {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  document.documentElement.setAttribute('data-theme', isDark ? 'light' : 'dark');
  el.btnThemeToggle.textContent = isDark ? 'Mode Gelap' : 'Mode Terang';
});

document.getElementById('btn-refresh-data').addEventListener('click', async () => {
  try {
    appState = await api.fetchState();
    renderActiveView();
  } catch {
    updateConnectivityBanner();
  }
});

async function handleSyncQueue() {
  try {
    const res = await api.syncQueue(navigator.onLine);
    if (res.syncedCount > 0) {
      appState = await api.fetchState();
      renderActiveView();
    }
    updateConnectivityBanner();
    if (res.error) {
      el.offlineBar.classList.remove('hidden');
      el.offlineText.textContent = `Sebagian data tersinkron (${res.syncedCount}). Sisa ${res.remaining} tertunda: ${res.error}`;
    }
  } catch (err) {
    updateConnectivityBanner();
  }
}

el.btnSyncQueue.addEventListener('click', handleSyncQueue);

document.getElementById('btn-confirm-cancel').addEventListener('click', closeConfirm);
document.getElementById('btn-confirm-ok').addEventListener('click', async () => {
  const fn = pendingConfirmFn;
  closeConfirm();
  if (typeof fn === 'function') await fn();
});

document.getElementById('btn-edit-close').addEventListener('click', closeEditModal);
document.getElementById('btn-edit-cancel').addEventListener('click', closeEditModal);
el.editForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!editingRecordId) return;
  const patch = {
    gallery: Number(document.getElementById('edit-gallery').value),
    pp: Number(document.getElementById('edit-pp').value),
    idler: Number(document.getElementById('edit-idler').value),
    size: document.getElementById('edit-size').value,
    cond: document.getElementById('edit-cond').value,
    date: document.getElementById('edit-date').value,
    old_fate: document.getElementById('edit-fate').value,
    failure_mode: document.getElementById('edit-cause').value,
    note: document.getElementById('edit-note').value
  };
  const check = validateReplacementInput(patch);
  if (!check.valid) {
    alert(check.errors.join('\n'));
    return;
  }
  try {
    const res = await api.updateReplacement(editingRecordId, patch, currentUser ? currentUser.full_name : 'Admin');
    if (res.state) appState = res.state;
    closeEditModal();
    renderActiveView();
  } catch (err) {
    alert(err.message || 'Gagal menyimpan perubahan');
  }
});

window.addEventListener('online', async () => {
  updateConnectivityBanner();
  if (defaultStorage.getPendingQueue().length > 0) {
    await handleSyncQueue();
  }
});
window.addEventListener('offline', updateConnectivityBanner);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// Boot
refreshLoginHints();
if (currentUser) {
  enterApp(currentUser);
}
