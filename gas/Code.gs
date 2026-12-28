/**
 * Google Apps Script Web App Backend for Tube Conveyor Maintenance Log
 * Bank Data: Google Sheets di Google Drive Admin (SI / Mechanical Engineer)
 */

const SCHEMA = {
  Users: ['username', 'password_hash', 'full_name', 'role', 'active'],
  Replacements: [
    'id', 'client_tx_id', 'created_at', 'date', 'gallery', 'pp', 'idler',
    'size', 'cond', 'prev_size', 'prev_cond', 'life_days', 'failure_mode',
    'old_fate', 'tech', 'note', 'stock_discrepancy', 'updated_at'
  ],
  Findings: [
    'id', 'client_tx_id', 'created_at', 'date', 'gallery', 'pp', 'idler',
    'symptom', 'priority', 'status', 'resolved_replacement_id', 'tech', 'note'
  ],
  Stock_Current: ['category', 'qty', 'min_threshold'],
  Refurb_Queue: ['size', 'qty'],
  Stock_Logs: ['id', 'date', 'category', 'delta', 'ref_type', 'note', 'actor'],
  Settings: ['key', 'value']
};

const ADMIN_ACTIONS = [
  'updateReplacement', 'deleteReplacement', 'adjustStock',
  'convertRefurb', 'importBaseline', 'updateSettings', 'saveUser'
];

function setupInitialSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureSchema_(ss);
  return 'Setup schema Google Sheets berhasil!';
}

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) || 'state';
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    ensureSchema_(ss);

    if (action === 'ping') {
      return jsonOut_({ ok: true, message: 'GAS Tube Conveyor API aktif' });
    }
    const token = (e && e.parameter && e.parameter.token) || '';
    const session = requireAuth_(token, false);
    if (!session) {
      return jsonOut_({ ok: false, error: 'Sesi login tidak valid atau telah berakhir. Silakan masuk ulang.' });
    }
    return jsonOut_({ ok: true, state: buildState_(ss, session.role === 'admin') });
  } catch (err) {
    return jsonOut_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = body.action;
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    ensureSchema_(ss);

    if (action === 'login') {
      return jsonOut_(handleLogin_(ss, body.username, body.password));
    }

    const requireAdmin = ADMIN_ACTIONS.indexOf(action) >= 0;
    const session = requireAuth_(body.token, requireAdmin);
    if (!session) {
      return jsonOut_({ ok: false, error: requireAdmin ? 'Akses ditolak: khusus Admin.' : 'Sesi tidak valid. Silakan login ulang.' });
    }

    const isAdmin = session.role === 'admin';
    if (action === 'replace') {
      return jsonOut_(handleReplace_(ss, body.payload || {}, isAdmin));
    }
    if (action === 'finding') {
      return jsonOut_(handleFinding_(ss, body.payload || {}, isAdmin));
    }
    if (action === 'updateReplacement') {
      return jsonOut_(handleUpdateReplacement_(ss, body.id, body.patch || {}, session.full_name));
    }
    if (action === 'deleteReplacement') {
      return jsonOut_(handleDeleteReplacement_(ss, body.id, session.full_name));
    }
    if (action === 'adjustStock') {
      return jsonOut_(handleAdjustStock_(ss, body.category, body.delta, body.note, session.full_name));
    }
    if (action === 'convertRefurb') {
      return jsonOut_(handleConvertRefurb_(ss, body.size, body.qty, session.full_name));
    }
    if (action === 'importBaseline') {
      return jsonOut_(handleImportBaseline_(ss, body.rows || [], session.full_name));
    }
    if (action === 'updateSettings') {
      return jsonOut_(handleUpdateSettings_(ss, body.patch || {}));
    }
    if (action === 'saveUser') {
      return jsonOut_(handleSaveUser_(ss, body.user || {}));
    }

    return jsonOut_({ ok: false, error: 'Aksi tidak dikenal: ' + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: err && err.message ? err.message : String(err) });
  } finally {
    lock.releaseLock();
  }
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function getAppSecret_() {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty('TC_AUTH_SECRET');
  if (!secret) {
    secret = Utilities.getUuid() + '-' + Utilities.getUuid();
    props.setProperty('TC_AUTH_SECRET', secret);
  }
  return secret;
}

function sha256Hex_(text) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text), Utilities.Charset.UTF_8);
  return bytes.map(function (b) {
    const v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function hashPassword_(username, rawPassword) {
  const salt = getAppSecret_();
  return 'sha256:' + sha256Hex_(salt + ':' + String(username).toLowerCase() + ':' + String(rawPassword));
}

function verifyPassword_(username, rawPassword, stored) {
  const s = String(stored || '');
  if (s.indexOf('sha256:') === 0) {
    return s === hashPassword_(username, rawPassword);
  }
  return s === String(rawPassword);
}

function issueToken_(user) {
  const token = Utilities.getUuid();
  const payload = {
    username: user.username,
    full_name: user.full_name,
    role: user.role,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000
  };
  PropertiesService.getScriptProperties().setProperty('TOK_' + token, JSON.stringify(payload));
  return token;
}

function requireAuth_(token, requireAdmin) {
  if (!token) return null;
  const raw = PropertiesService.getScriptProperties().getProperty('TOK_' + String(token));
  if (!raw) return null;
  try {
    const session = JSON.parse(raw);
    if (!session || session.exp < Date.now()) return null;
    if (requireAdmin && session.role !== 'admin') return null;
    return session;
  } catch (e) {
    return null;
  }
}

function formatDateCell_(ss, val) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  }
  return String(val || '').slice(0, 10);
}

function ensureSchema_(ss) {
  Object.keys(SCHEMA).forEach(function (name) {
    let sh = ss.getSheetByName(name);
    if (!sh) {
      sh = ss.insertSheet(name);
      sh.appendRow(SCHEMA[name]);
    } else if (sh.getLastRow() === 0) {
      sh.appendRow(SCHEMA[name]);
    }
  });

  const usersSh = ss.getSheetByName('Users');
  if (usersSh.getLastRow() === 1) {
    usersSh.appendRow(['admin.si', hashPassword_('admin.si', 'admin123'), 'SI / Mech Engineer', 'admin', true]);
    usersSh.appendRow(['rizal.tech', hashPassword_('rizal.tech', '123456'), 'Rizal S.', 'tech', true]);
    usersSh.appendRow(['andi.tech', hashPassword_('andi.tech', '123456'), 'Andi P.', 'tech', true]);
  }

  const stockSh = ss.getSheetByName('Stock_Current');
  if (stockSh.getLastRow() === 1) {
    stockSh.appendRow(['Normal|Baru', 0, 6]);
    stockSh.appendRow(['Normal|Refurbish', 0, 5]);
    stockSh.appendRow(['Heavy|Baru', 0, 4]);
    stockSh.appendRow(['Heavy|Refurbish', 0, 4]);
  }

  const queueSh = ss.getSheetByName('Refurb_Queue');
  if (queueSh.getLastRow() === 1) {
    queueSh.appendRow(['Normal', 0]);
    queueSh.appendRow(['Heavy', 0]);
  }

  const setSh = ss.getSheetByName('Settings');
  if (setSh.getLastRow() === 1) {
    setSh.appendRow(['total_galleries', '249']);
    setSh.appendRow(['total_pps', '10']);
    setSh.appendRow(['left_label', 'Sisi Barat']);
    setSh.appendRow(['right_label', 'Sisi Timur']);
  }
}

function readObjects_(sh) {
  const vals = sh.getDataRange().getValues();
  if (vals.length < 2) return [];
  const headers = vals[0];
  return vals.slice(1).map(function (row) {
    const obj = {};
    headers.forEach(function (h, i) { obj[h] = row[i]; });
    return obj;
  });
}

function handleLogin_(ss, username, password) {
  const uname = String(username || '').trim().toLowerCase();
  const pass = String(password || '');
  const sh = ss.getSheetByName('Users');
  const users = readObjects_(sh);
  const found = users.find(function (u) {
    const isActive = u.active === true || String(u.active).toUpperCase() === 'TRUE';
    const stored = u.password_hash !== undefined ? u.password_hash : u.password;
    return String(u.username).toLowerCase() === uname && isActive && verifyPassword_(uname, pass, stored);
  });
  if (!found) {
    return { ok: false, error: 'Username atau password salah, atau akun dinonaktifkan.' };
  }
  const userOut = { username: found.username, full_name: found.full_name, role: found.role };
  return { ok: true, user: userOut, token: issueToken_(userOut) };
}

function handleReplace_(ss, payload, isAdmin) {
  const repSh = ss.getSheetByName('Replacements');
  const existing = readObjects_(repSh);
  const txId = String(payload.client_tx_id || ('tx-' + Utilities.getUuid()));

  if (existing.some(function (r) { return String(r.client_tx_id) === txId; })) {
    return { ok: true, deduplicated: true, state: buildState_(ss, isAdmin) };
  }

  const category = payload.size + '|' + payload.cond;
  const dateStr = formatDateCell_(ss, payload.date);
  const stockRes = mutateStock_(ss, category, -1, 'Replacement',
    'G ' + payload.gallery + ' · PP ' + payload.pp + ' · Idler ' + payload.idler,
    payload.tech || 'Teknisi', dateStr);

  const now = new Date().toISOString();
  const newId = 'r-' + Utilities.getUuid();
  repSh.appendRow([
    newId, txId, now, dateStr,
    Number(payload.gallery), Number(payload.pp), Number(payload.idler),
    payload.size, payload.cond, '', '', '',
    payload.failure_mode || 'Preventive',
    payload.old_fate || 'Scrap',
    payload.tech || 'Teknisi',
    payload.note || '',
    stockRes.wasZeroOrBelow,
    now
  ]);

  if (payload.old_fate === 'Antrean Refurbish') {
    mutateRefurbQueue_(ss, payload.size, 1);
  }

  closeMatchingFindings_(ss, Number(payload.gallery), Number(payload.pp), Number(payload.idler), newId);
  recomputeAllLifecycles_(ss);

  return { ok: true, state: buildState_(ss, isAdmin) };
}

function handleFinding_(ss, payload, isAdmin) {
  const findSh = ss.getSheetByName('Findings');
  const existing = readObjects_(findSh);
  const txId = String(payload.client_tx_id || ('tx-f-' + Utilities.getUuid()));
  if (existing.some(function (f) { return String(f.client_tx_id) === txId; })) {
    return { ok: true, deduplicated: true, state: buildState_(ss, isAdmin) };
  }
  const now = new Date().toISOString();
  findSh.appendRow([
    'f-' + Utilities.getUuid(), txId, now, formatDateCell_(ss, payload.date),
    Number(payload.gallery), Number(payload.pp), Number(payload.idler),
    payload.symptom || 'Abnormal Noise',
    payload.priority || 'Pantau',
    'Open', '', payload.tech || 'Teknisi', payload.note || ''
  ]);
  return { ok: true, state: buildState_(ss, isAdmin) };
}

function handleUpdateReplacement_(ss, id, patch, actor) {
  const sh = ss.getSheetByName('Replacements');
  const vals = sh.getDataRange().getValues();
  const headers = vals[0];
  const idIdx = headers.indexOf('id');

  for (let r = 1; r < vals.length; r++) {
    if (String(vals[r][idIdx]) === String(id)) {
      const oldObj = {};
      headers.forEach(function (h, i) { oldObj[h] = vals[r][i]; });

      const nextSize = patch.size || oldObj.size;
      const nextCond = patch.cond || oldObj.cond;
      const nextFate = patch.old_fate || oldObj.old_fate;
      const oldCat = oldObj.size + '|' + oldObj.cond;
      const newCat = nextSize + '|' + nextCond;
      const dateStr = formatDateCell_(ss, patch.date || oldObj.date);

      let nextDiscrepancy = oldObj.stock_discrepancy === true || String(oldObj.stock_discrepancy).toUpperCase() === 'TRUE';
      if (oldCat !== newCat) {
        mutateStock_(ss, oldCat, 1, 'Adjustment', 'Koreksi edit ' + id, actor, dateStr);
        const resNew = mutateStock_(ss, newCat, -1, 'Adjustment', 'Koreksi edit ' + id, actor, dateStr);
        nextDiscrepancy = resNew.wasZeroOrBelow;
      }

      if (oldObj.old_fate !== nextFate || oldObj.size !== nextSize) {
        if (oldObj.old_fate === 'Antrean Refurbish') mutateRefurbQueue_(ss, oldObj.size, -1);
        if (nextFate === 'Antrean Refurbish') mutateRefurbQueue_(ss, nextSize, 1);
      }

      const updates = {
        date: dateStr,
        gallery: Number(patch.gallery !== undefined ? patch.gallery : oldObj.gallery),
        pp: Number(patch.pp !== undefined ? patch.pp : oldObj.pp),
        idler: Number(patch.idler !== undefined ? patch.idler : oldObj.idler),
        size: nextSize,
        cond: nextCond,
        failure_mode: patch.failure_mode !== undefined ? patch.failure_mode : oldObj.failure_mode,
        old_fate: nextFate,
        note: patch.note !== undefined ? patch.note : oldObj.note,
        stock_discrepancy: nextDiscrepancy,
        updated_at: new Date().toISOString()
      };

      Object.keys(updates).forEach(function (k) {
        const col = headers.indexOf(k);
        if (col >= 0) sh.getRange(r + 1, col + 1).setValue(updates[k]);
      });

      recomputeAllLifecycles_(ss);
      return { ok: true, state: buildState_(ss, true) };
    }
  }
  return { ok: false, error: 'Data tidak ditemukan' };
}

function handleDeleteReplacement_(ss, id, actor) {
  const sh = ss.getSheetByName('Replacements');
  const vals = sh.getDataRange().getValues();
  const headers = vals[0];
  const idIdx = headers.indexOf('id');

  for (let r = 1; r < vals.length; r++) {
    if (String(vals[r][idIdx]) === String(id)) {
      const obj = {};
      headers.forEach(function (h, i) { obj[h] = vals[r][i]; });

      mutateStock_(ss, obj.size + '|' + obj.cond, 1, 'Adjustment',
        'Hapus log G ' + obj.gallery + ' · PP ' + obj.pp + ' · Idler ' + obj.idler, actor);
      if (obj.old_fate === 'Antrean Refurbish') mutateRefurbQueue_(ss, obj.size, -1);

      sh.deleteRow(r + 1);
      recomputeAllLifecycles_(ss);
      return { ok: true, state: buildState_(ss, true) };
    }
  }
  return { ok: false, error: 'Data tidak ditemukan' };
}

function handleAdjustStock_(ss, category, delta, note, actor) {
  const d = Number(delta) || 0;
  mutateStock_(ss, category, d, d > 0 ? 'Purchase' : 'Adjustment', note || 'Penyesuaian Admin', actor || 'Admin');
  return { ok: true, state: buildState_(ss, true) };
}

function handleConvertRefurb_(ss, size, qty, actor) {
  const qSh = ss.getSheetByName('Refurb_Queue');
  const vals = qSh.getDataRange().getValues();
  for (let r = 1; r < vals.length; r++) {
    if (vals[r][0] === size) {
      const avail = Number(vals[r][1]) || 0;
      const moved = Math.min(avail, Math.max(0, Number(qty) || 1));
      if (moved > 0) {
        qSh.getRange(r + 1, 2).setValue(avail - moved);
        mutateStock_(ss, size + '|Refurbish', moved, 'Refurb_Done', 'Selesai refurbish (' + moved + ' pcs)', actor || 'Admin');
      }
      break;
    }
  }
  return { ok: true, state: buildState_(ss, true) };
}

function handleImportBaseline_(ss, rows, actor) {
  const repSh = ss.getSheetByName('Replacements');
  const now = new Date().toISOString();
  const toAppend = [];
  rows.forEach(function (row, idx) {
    if (!row.date || !row.gallery || !row.pp || !row.idler) return;
    const dateStr = formatDateCell_(ss, row.date);
    toAppend.push([
      'base-' + Utilities.getUuid(),
      'base-' + dateStr + '-' + row.gallery + '-' + row.pp + '-' + row.idler + '-' + idx,
      now, dateStr, Number(row.gallery), Number(row.pp), Number(row.idler),
      row.size === 'Heavy' ? 'Heavy' : 'Normal',
      row.cond === 'Refurbish' ? 'Refurbish' : 'Baru',
      '', '', '', 'Baseline Awal', 'Scrap', actor, row.note || 'Import baseline', false, now
    ]);
  });
  if (toAppend.length > 0) {
    repSh.getRange(repSh.getLastRow() + 1, 1, toAppend.length, toAppend[0].length).setValues(toAppend);
    recomputeAllLifecycles_(ss);
  }
  return { ok: true, imported: toAppend.length, state: buildState_(ss, true) };
}

function handleUpdateSettings_(ss, patch) {
  const sh = ss.getSheetByName('Settings');
  const vals = sh.getDataRange().getValues();
  Object.keys(patch).forEach(function (key) {
    let updated = false;
    for (let r = 1; r < vals.length; r++) {
      if (vals[r][0] === key) {
        sh.getRange(r + 1, 2).setValue(String(patch[key]));
        updated = true;
        break;
      }
    }
    if (!updated) sh.appendRow([key, String(patch[key])]);
  });
  return { ok: true, state: buildState_(ss, true) };
}

function handleSaveUser_(ss, user) {
  const sh = ss.getSheetByName('Users');
  const vals = sh.getDataRange().getValues();
  const uname = String(user.username || '').trim().toLowerCase();
  if (!uname) return { ok: false, error: 'Username wajib diisi' };

  for (let r = 1; r < vals.length; r++) {
    if (String(vals[r][0]).toLowerCase() === uname) {
      if (user.pass) sh.getRange(r + 1, 2).setValue(hashPassword_(uname, user.pass));
      if (user.full_name) sh.getRange(r + 1, 3).setValue(user.full_name);
      if (user.role) sh.getRange(r + 1, 4).setValue(user.role);
      if (user.active !== undefined) sh.getRange(r + 1, 5).setValue(Boolean(user.active));
      return { ok: true, state: buildState_(ss, true) };
    }
  }
  sh.appendRow([uname, hashPassword_(uname, user.pass || '123456'), user.full_name || uname, user.role || 'tech', true]);
  return { ok: true, state: buildState_(ss, true) };
}

function mutateStock_(ss, category, delta, refType, note, actor, dateStr) {
  const sh = ss.getSheetByName('Stock_Current');
  const vals = sh.getDataRange().getValues();
  let wasZeroOrBelow = false;

  for (let r = 1; r < vals.length; r++) {
    if (vals[r][0] === category) {
      const cur = Number(vals[r][1]) || 0;
      wasZeroOrBelow = delta < 0 && cur <= 0;
      sh.getRange(r + 1, 2).setValue(cur + Number(delta));
      break;
    }
  }

  const logSh = ss.getSheetByName('Stock_Logs');
  logSh.appendRow([
    'sl-' + Utilities.getUuid(),
    dateStr || Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd'),
    category, Number(delta), refType, note || '-', actor || 'System'
  ]);

  return { wasZeroOrBelow: wasZeroOrBelow };
}

function mutateRefurbQueue_(ss, size, delta) {
  const sh = ss.getSheetByName('Refurb_Queue');
  const vals = sh.getDataRange().getValues();
  for (let r = 1; r < vals.length; r++) {
    if (vals[r][0] === size) {
      const cur = Number(vals[r][1]) || 0;
      sh.getRange(r + 1, 2).setValue(Math.max(0, cur + Number(delta)));
      break;
    }
  }
}

function closeMatchingFindings_(ss, gallery, pp, idler, replacementId) {
  const sh = ss.getSheetByName('Findings');
  const vals = sh.getDataRange().getValues();
  const headers = vals[0];
  const gIdx = headers.indexOf('gallery');
  const pIdx = headers.indexOf('pp');
  const iIdx = headers.indexOf('idler');
  const stIdx = headers.indexOf('status');
  const resIdx = headers.indexOf('resolved_replacement_id');

  for (let r = 1; r < vals.length; r++) {
    if (vals[r][stIdx] === 'Open' &&
        Number(vals[r][gIdx]) === gallery &&
        Number(vals[r][pIdx]) === pp &&
        Number(vals[r][iIdx]) === idler) {
      sh.getRange(r + 1, stIdx + 1).setValue('Selesai');
      sh.getRange(r + 1, resIdx + 1).setValue(replacementId);
    }
  }
}

function recomputeAllLifecycles_(ss) {
  const sh = ss.getSheetByName('Replacements');
  const vals = sh.getDataRange().getValues();
  if (vals.length < 2) return;
  const headers = vals[0];
  const gIdx = headers.indexOf('gallery');
  const pIdx = headers.indexOf('pp');
  const iIdx = headers.indexOf('idler');
  const dIdx = headers.indexOf('date');
  const cIdx = headers.indexOf('created_at');
  const sIdx = headers.indexOf('size');
  const condIdx = headers.indexOf('cond');
  const psIdx = headers.indexOf('prev_size');
  const pcIdx = headers.indexOf('prev_cond');
  const ldIdx = headers.indexOf('life_days');

  const groups = {};
  for (let r = 1; r < vals.length; r++) {
    vals[r][dIdx] = formatDateCell_(ss, vals[r][dIdx]);
    const key = vals[r][gIdx] + '|' + vals[r][pIdx] + '|' + vals[r][iIdx];
    if (!groups[key]) groups[key] = [];
    groups[key].push({ rowIndex: r, data: vals[r] });
  }

  Object.keys(groups).forEach(function (key) {
    const list = groups[key];
    list.sort(function (a, b) {
      const cmp = String(a.data[dIdx]).localeCompare(String(b.data[dIdx]));
      if (cmp !== 0) return cmp;
      return String(a.data[cIdx]).localeCompare(String(b.data[cIdx]));
    });

    for (let i = 0; i < list.length; i++) {
      const cur = list[i].data;
      if (i === 0) {
        cur[psIdx] = '';
        cur[pcIdx] = '';
        cur[ldIdx] = '';
      } else {
        const prev = list[i - 1].data;
        const t1 = new Date(prev[dIdx] + 'T00:00:00Z').getTime();
        const t2 = new Date(cur[dIdx] + 'T00:00:00Z').getTime();
        cur[psIdx] = prev[sIdx];
        cur[pcIdx] = prev[condIdx];
        cur[ldIdx] = Math.max(0, Math.round((t2 - t1) / 86400000));
      }
    }
  });

  sh.getRange(2, 1, vals.length - 1, headers.length).setValues(vals.slice(1));
}

function buildState_(ss, includeUsers) {
  const records = readObjects_(ss.getSheetByName('Replacements')).map(function (r) {
    r.date = formatDateCell_(ss, r.date);
    r.gallery = Number(r.gallery);
    r.pp = Number(r.pp);
    r.idler = Number(r.idler);
    r.life_days = r.life_days === '' || r.life_days === null ? null : Number(r.life_days);
    r.stock_discrepancy = r.stock_discrepancy === true || String(r.stock_discrepancy).toUpperCase() === 'TRUE';
    return r;
  }).reverse();

  const findings = readObjects_(ss.getSheetByName('Findings')).map(function (f) {
    f.date = formatDateCell_(ss, f.date);
    f.gallery = Number(f.gallery);
    f.pp = Number(f.pp);
    f.idler = Number(f.idler);
    return f;
  }).reverse();

  const stock = {};
  const stockMin = {};
  readObjects_(ss.getSheetByName('Stock_Current')).forEach(function (s) {
    stock[s.category] = Number(s.qty) || 0;
    stockMin[s.category] = Number(s.min_threshold) || 4;
  });

  const refurbQueue = { Normal: 0, Heavy: 0 };
  readObjects_(ss.getSheetByName('Refurb_Queue')).forEach(function (q) {
    refurbQueue[q.size] = Number(q.qty) || 0;
  });

  const stockLogs = readObjects_(ss.getSheetByName('Stock_Logs')).map(function (l) {
    l.date = formatDateCell_(ss, l.date);
    l.delta = Number(l.delta) || 0;
    return l;
  }).reverse();

  const settings = {};
  readObjects_(ss.getSheetByName('Settings')).forEach(function (row) {
    settings[row.key] = row.value;
  });
  settings.total_galleries = Number(settings.total_galleries) || 249;
  settings.total_pps = Number(settings.total_pps) || 10;

  const users = includeUsers ? readObjects_(ss.getSheetByName('Users')).map(function (u) {
    return { username: u.username, full_name: u.full_name, role: u.role, active: u.active === true || String(u.active).toUpperCase() === 'TRUE' };
  }) : [];

  return {
    records: records,
    findings: findings,
    stock: stock,
    stockMin: stockMin,
    refurbQueue: refurbQueue,
    stockLogs: stockLogs,
    settings: settings,
    users: users
  };
}
