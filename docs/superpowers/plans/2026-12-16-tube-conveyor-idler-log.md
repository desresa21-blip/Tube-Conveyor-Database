# Tube Conveyor Roller Replacement & Maintenance App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a zero-build, offline-first field-friendly PWA web app and Google Apps Script backend to track Tube Conveyor roller replacements (`249 Galleries × 10 Plates × 12 Idlers`), inspections, 4-category stock, service-life statistics, Pareto 80:20 Helicopter View, and 249-Gallery Heatmap on Google Drive.

**Architecture:** A self-contained static ES-module frontend (`index.html`, `styles.css`, `sw.js`, `src/*.js`) communicates via HTTPS `fetch` with a Google Apps Script Web App (`gas/Code.gs`) backed by a 7-tab Google Sheet on Google Drive, with a built-in Demo/Local mode when no GAS URL is configured yet. All unit/integration tests run directly in Chromium (`msedge.exe`/`chrome.exe` or local HTTP test harness) with zero Node.js or Python dependencies.

**Tech Stack:** HTML5, Vanilla CSS (zero external CDN), Vanilla JavaScript (ES Modules), Inline SVG, Service Worker + IndexedDB/localStorage, Google Apps Script (`Code.gs`) + Google Sheets.

**Spec:** `docs/superpowers/specs/2026-12-16-tube-conveyor-idler-log-design.md`

## Global Constraints

- Zero Node.js, npm, or Python build steps; must run directly from static files over HTTP/HTTPS (GitHub Pages, Vercel, Cloudflare Pages, or local PowerShell HTTP server).
- Zero external CSS/JS CDNs in production so cold-start offline PWA works in conveyor signal blank spots.
- Asset hierarchy: `TOTAL_GALLERIES = 249` (`G 1`–`G 249`), `TOTAL_PPS = 10` (`PP 1`–`PP 10`, all active, strip ordered `PP 10 → PP 1`), `12` idlers per plate (`1–6` Upper strand, `7–12` Lower strand, clockwise from 12 o'clock).
- Role-based `Account/Login` portal (`tech` vs `admin` accounts in `Users` tab); Technician sees field input only, Admin sees full console + field view switch.
- Field-friendly UX: minimum `44px` tap targets, high-contrast outdoor legibility, numeric Gallery quick-jump, and mandatory pre-submit Confirmation Modal (*"Apakah data yang akan disubmit sudah sesuai?"*).
- Service life (`life_days`) is attributed to the **removed** roller (`prev_size`, `prev_cond`), never the newly installed roller.
- Stock categories: `Normal|Baru`, `Normal|Refurbish`, `Heavy|Baru`, `Heavy|Refurbish`; offline/emergency syncs are accepted even at `0` stock (`stock_discrepancy = TRUE`), while online inputs warn when stock is `0`.
- Dedicated Admin views: **Helicopter View** (monthly stacked trend + Pareto 80:20 by Gallery / Idler / Failure Mode) and separate **Heatmap 249 Gallery** tab (`30 / 90 / 365 / All` days, red if open `Segera Ganti` finding or `>= 3` gallery replacements or `>= 2` same-idler replacements).

## Review Focus

1. **Out-of-order / backdated replacement dates:** Inserting or editing a replacement dated *between* two existing records at `(gallery, pp, idler)` must recalculate `life_days`, `prev_size`, and `prev_cond` across the chronological chain rather than only checking the latest row (pinned in Task 2).
2. **Idempotent offline queue replay & partial sync:** Re-sending an already-processed `client_tx_id` when network drops after server commit must not duplicate rows or double-deduct stock (pinned in Task 3 & Task 7).
3. **Zero/empty-state Pareto & Heatmap safety:** With `0` replacements or `0` `life_days` baselines, Pareto 80:20, trend chart, and average service-life must render clean empty/zero states without `NaN` or division-by-zero (pinned in Task 2 & Task 4).
4. **CSV export formula/quote escaping & UTF-8 BOM:** Notes containing commas, double quotes, or Indonesian characters must produce valid UTF-8 BOM CSV without breaking Excel columns (pinned in Task 2).
5. **Admin edit changing size/cond/fate on existing record:** Editing an existing replacement's `size`, `cond`, or `old_fate` must compute the net stock delta (`+1` old category, `-1` new category) and adjust `Refurb_Queue` cleanly (pinned in Task 7).

---

### Task 1: Test Harness & Project Constants (`src/config.js`, `tests/test-runner.html`)

**Files:**
- Create: `src/config.js`
- Create: `tests/assert.js`
- Create: `tests/test-runner.html`

**Interfaces:**
- Produces (`src/config.js`):
  - `TOTAL_GALLERIES` (`249`), `TOTAL_PPS` (`10`)
  - `HEX_SLOTS` (12 objects `{ num, cx, cy, rot, strand, side }`)
  - `FAILURE_MODES`, `FINDING_SYMPTOMS`, `STOCK_CATEGORIES`
  - `DEFAULT_SETTINGS` (`{ total_galleries: 249, total_pps: 10, left_label: 'Sisi Barat', right_label: 'Sisi Timur', gas_url: '' }`)
- Produces (`tests/assert.js`):
  - `test(name, fn)`, `assertEqual(actual, expected, msg)`, `assertDeepEqual(actual, expected, msg)`, `assertThrows(fn, msg)`, `runAllTests()`

- [ ] **Step 1: Create `tests/assert.js` and `tests/test-runner.html`**

Minimal browser ES-module test runner that executes registered tests, prints `[PASS]` / `[FAIL]` lines into `<pre id="test-output">`, and sets `document.title` to `TESTS_PASS` or `TESTS_FAIL` so headless Edge/Chrome verification can assert on DOM output cleanly.

- [ ] **Step 2: Create `src/config.js`**

Export `TOTAL_GALLERIES = 249`, `TOTAL_PPS = 10`, `STOCK_CATEGORIES = ['Normal|Baru', 'Normal|Refurbish', 'Heavy|Baru', 'Heavy|Refurbish']`, `FAILURE_MODES`, `FINDING_SYMPTOMS`, `DEFAULT_SETTINGS`, and `HEX_SLOTS` matching Fig. 41 clockwise 12-o'clock geometry (`1–6` Upper around `(160, 108)`, `7–12` Lower around `(160, 296)`).

- [ ] **Step 3: Verify test runner loads in headless Edge**

Run local PowerShell static server on a test port and verify `tests/test-runner.html` renders `TESTS_PASS` with 0 console errors.

---

### Task 2: Domain Logic — Service Life Attribution, Pareto 80:20, Heatmap, and CSV (`src/domain.js`)

**Files:**
- Create: `src/domain.js`
- Test: `tests/domain.test.js`

**Interfaces:**
- Consumes: `TOTAL_GALLERIES`, `TOTAL_PPS`, `STOCK_CATEGORIES` from `src/config.js`
- Produces (`src/domain.js`):
  - `daysBetween(d1, d2) -> number`
  - `recomputePositionLifecycles(records) -> Array<Record>` (sorts per `(gallery, pp, idler)` by `date ASC, created_at ASC`, sets `prev_size`, `prev_cond`, `life_days` from prior record)
  - `computeServiceLifeStats(records) -> Record<categoryKey, { avgDays, count }>` (groups by `prev_size|prev_cond`, ignores `life_days == null`)
  - `computeMonthlyTrend(records, referenceDate, monthsCount = 6) -> Array<{ month, label, baru, refurbish, normal, heavy }>`
  - `computePareto(records, dimension) -> { items: Array<{ key, count, cumPct, isVital }>, total: number, vitalCount: number, vitalSharePct: number }` (`dimension` in `'gallery' | 'idler' | 'cause'`)
  - `computeGalleryHeatmap(records, findings, options) -> { cells: Array<{ gallery, status, repCount, openFindingsCount, urgentCount, maxSameIdlerCount }>, counts: { ok, moderate, warn, critical } }` (`options: { periodDays, metric, referenceDate }`)
  - `validateReplacementInput(input) -> { valid: boolean, errors: string[] }`
  - `buildCsvExport(records) -> string` (starts with `\uFEFF`, escapes quotes/commas/newlines)

- [ ] **Step 1: Write failing tests in `tests/domain.test.js`**

Write tests covering:
- `test_recomputePositionLifecycles_attributes_to_removed_roller`: installing `Normal|Baru` on `2026-06-09`, replacing with `Normal|Refurbish` on `2026-09-05` (`88` days), then replacing with `Heavy|Baru` on `2026-12-08` (`94` days) -> `computeServiceLifeStats` attributes `88` days to `Normal|Baru` and `94` days to `Normal|Refurbish`, NOT to `Heavy|Baru`.
- `test_recomputePositionLifecycles_handles_backdated_insert` *(Review Focus #1)*: inserting a `2026-08-01` record between `2026-06-01` and `2026-10-01` updates both middle and final `life_days`, `prev_size`, `prev_cond`.
- `test_computePareto_empty_and_80_20_cutoff` *(Review Focus #3)*: empty records returns `{ items: [], total: 0, vitalCount: 0, vitalSharePct: 0 }`; skewed counts `[8, 1, 1]` marks first item `isVital: true` (`cumPct: 80`).
- `test_computeGalleryHeatmap_period_and_hotspot_rules`: `>= 3` gallery replacements OR `>= 2` same-idler replacements OR `Segera Ganti` finding produces `'critical'`; `'Pantau'` produces `'warn'`; `1–2` spread replacements produces `'moderate'`; records outside `periodDays` are excluded.
- `test_buildCsvExport_escapes_quotes_commas_and_bom` *(Review Focus #4)*: note `'Macet, bunyi "kasar"'` exports with `\uFEFF` header and `""` escaped quotes.

- [ ] **Step 2: Run tests to verify failure**

Open `tests/test-runner.html` in headless Edge; confirm FAIL on missing `src/domain.js` exports.

- [ ] **Step 3: Implement `src/domain.js`**

Implement pure functions cleanly with no DOM dependencies.

- [ ] **Step 4: Run tests to verify all pass**

Open `tests/test-runner.html` in headless Edge; confirm all Task 2 tests PASS.

---

### Task 3: Offline Storage, Idempotent Queue & Demo/GAS API Client (`src/storage.js`, `src/api.js`)

**Files:**
- Create: `src/storage.js`
- Create: `src/api.js`
- Test: `tests/offline.test.js`

**Interfaces:**
- Consumes: `DEFAULT_SETTINGS` from `src/config.js`, `recomputePositionLifecycles` from `src/domain.js`
- Produces (`src/storage.js`):
  - `loadSession()`, `saveSession(session)`, `clearSession()`
  - `loadSnapshot()`, `saveSnapshot(snapshot)`
  - `getPendingQueue()`, `enqueueTx(tx)` (assigns `client_tx_id`), `removeTx(clientTxId)`
  - `loadGasUrl()`, `saveGasUrl(url)`
- Produces (`src/api.js`):
  - `createApiClient({ getGasUrl, storage })` returning `{ login, fetchState, submitReplacement, submitFinding, updateReplacement, deleteReplacement, adjustStock, convertRefurbQueue, importBaselineCsv, updateSettings, syncQueue }`
  - In Demo/Local mode (when `gas_url` is empty), persists mutations cleanly in local snapshot so the full app is immediately usable and testable, applying exact same `recomputePositionLifecycles`, `stock_discrepancy` on `0` stock, and `client_tx_id` deduplication as `gas/Code.gs`.

- [ ] **Step 1: Write failing tests in `tests/offline.test.js`**

Write tests covering:
- `test_enqueue_and_idempotent_replay_does_not_duplicate` *(Review Focus #2)*: submitting the same `client_tx_id` twice results in 1 replacement row and `-1` stock deduction only.
- `test_offline_sync_at_zero_stock_marks_discrepancy`: submitting a replacement when `Stock_Current` is `0` with `fromOffline: true` succeeds, sets `qty = -1`, and sets `stock_discrepancy = true`.
- `test_admin_edit_recalculates_stock_delta_and_refurb_queue` *(Review Focus #5)*: changing a replacement from `Normal|Baru|Antrean Refurbish` to `Heavy|Refurbish|Scrap` adds `+1` to `Normal|Baru`, `-1` to `Heavy|Refurbish`, and `-1` from `Refurb_Queue.Normal`.

- [ ] **Step 2: Run tests to verify failure**

Run `tests/test-runner.html` in headless Edge; confirm FAIL.

- [ ] **Step 3: Implement `src/storage.js` and `src/api.js`**

Implement `localStorage`-backed snapshot + queue (with `IndexedDB` mirror fallback if quota needs), UUID `client_tx_id` generation, idempotency set tracking (`processed_tx_ids`), and `fetch` calls to Apps Script `doGet`/`doPost` using `text/plain` JSON payload (avoids CORS preflight issues with Google Apps Script!).

- [ ] **Step 4: Run tests to verify all pass**

Run `tests/test-runner.html` in headless Edge; confirm all Task 3 tests PASS.

---

### Task 4: Interactive SVG Fig. 41 & Helicopter Charts (`src/svg-fig41.js`)

**Files:**
- Create: `src/svg-fig41.js`
- Test: `tests/charts.test.js`

**Interfaces:**
- Consumes: `HEX_SLOTS` from `src/config.js`
- Produces (`src/svg-fig41.js`):
  - `renderFig41Svg(containerEl, { selectedIdler, recordsForPlate, findingsForPlate, leftLabel, rightLabel, referenceDate, onSelectIdler })`
  - `renderTrendChartSvg(containerEl, trendData)`
  - `renderParetoChartSvg(containerEl, paretoResult)`

- [ ] **Step 1: Write failing tests in `tests/charts.test.js`**

Write DOM tests covering:
- `test_renderFig41Svg_renders_12_clickable_idlers_and_orientation`: mounts into a div, asserts 12 `[data-idler]` elements (`1..12`), verifies `leftLabel` and `rightLabel` text, and triggers click callback on `Idler 11`.
- `test_renderParetoChartSvg_handles_empty_and_populated_data` *(Review Focus #3)*: renders empty-state message when `items` is empty without throwing; renders `80%` threshold line and bars when populated.

- [ ] **Step 2: Run tests to verify failure**

Run `tests/test-runner.html`; confirm FAIL.

- [ ] **Step 3: Implement `src/svg-fig41.js`**

Render crisp Fig. 41 SVG with large hit targets (`>= 44px` effective tap radius around each roller), high-contrast numbers, status colors (Dipilih / Temuan Kritis / Temuan Pantau / Baru <=30h / Lama >180h), plus responsive SVG charts for Monthly Trend and Pareto 80:20.

- [ ] **Step 4: Run tests to verify all pass**

Run `tests/test-runner.html`; confirm all Task 4 tests PASS.

---

### Task 5: Google Apps Script Backend (`gas/Code.gs`) & Setup Guide (`README.md`)

**Files:**
- Create: `gas/Code.gs`
- Create: `README.md`

**Interfaces:**
- Implements HTTP JSON endpoints matching `src/api.js`:
  - `doGet(e)` (`action=state|ping`)
  - `doPost(e)` (`action=login|replace|finding|updateReplacement|deleteReplacement|adjustStock|convertRefurb|importBaseline|updateSettings|syncBatch`)
  - Uses `LockService.getScriptLock()` on all writes, auto-creates missing sheets (`Users`, `Replacements`, `Findings`, `Stock_Current`, `Refurb_Queue`, `Stock_Logs`, `Settings`) with default seeded admin/tech accounts (`admin.si` / `admin123`, `rizal.tech` / `123456`) and 4 stock rows on first run.

- [ ] **Step 1: Implement `gas/Code.gs`**

Include `ensureSchema_()`, `login_()`, `getState_()`, `handleReplace_()` (with `client_tx_id` idempotency, `life_days` / `prev_size` / `prev_cond` chain recomputation, `stock_discrepancy` tracking, auto-closing matching `Open` findings), `handleUpdateOrDeleteReplacement_()` (recomputes lifecycle + stock delta + `Refurb_Queue` delta), `handleFinding_()`, `handleStock_()`, `handleImportBaseline_()`, and `handleSettings_()`.

- [ ] **Step 2: Write `README.md`**

Clear Indonesian guide: (1) Buat Google Sheet baru di Drive, (2) Buka Extensions → Apps Script, salin `gas/Code.gs`, jalankan `setupInitialSheet()` sekali, (3) Deploy sebagai Web App (*Execute as: Me*, *Who has access: Anyone*), (4) Tempel URL Web App ke menu Akun & Drive atau `src/config.js`, (5) Cara hosting gratis di GitHub Pages / Vercel & install PWA di HP Android/iOS.

---

### Task 6: Field-Friendly Stylesheet, App Shell & Login Portal (`index.html`, `styles.css`, `manifest.webmanifest`, `sw.js`)

**Files:**
- Create: `styles.css`
- Create: `index.html`
- Create: `manifest.webmanifest`
- Create: `sw.js`

**Interfaces:**
- Produces DOM hooks consumed by `src/app.js`, `src/ui-tech.js`, `src/ui-admin.js`.

- [ ] **Step 1: Create `styles.css`**

Write clean, self-contained responsive CSS (outdoor high-contrast daylight palette + dark-mode toggle or clean industrial slate theme, `>= 44px` tap targets, large segmented toggle pills, mobile sticky submit footer, clean print/table styles).

- [ ] **Step 2: Create `index.html`, `manifest.webmanifest`, and `sw.js`**

- `index.html`: Semantic `view-login` (`Account/Login` corporate card style with username, password/PIN, show-password toggle, role indicator, optional GAS URL config link for first-time setup), `app-shell`, `view-tech`, `view-admin`, `#confirm-modal`, and `#edit-modal`.
- `sw.js`: Cache-first strategy for static app shell (`./`, `index.html`, `styles.css`, `src/*.js`, `manifest.webmanifest`).

---

### Task 7: Technician Field UI, Pre-Submit Confirmation & Admin Console (`src/ui-tech.js`, `src/ui-admin.js`, `src/app.js`)

**Files:**
- Create: `src/ui-tech.js`
- Create: `src/ui-admin.js`
- Create: `src/app.js`

**Interfaces:**
- Consumes: `src/config.js`, `src/domain.js`, `src/storage.js`, `src/api.js`, `src/svg-fig41.js`
- Produces: Complete interactive Technician Mobile Field Flow + Admin Console (Helicopter View & Pareto 80:20, Plate Matrix & Service Life, Heatmap 249 Gallery, Backlog, History & Edit + CSV Export, Stock & Refurbish Queue, User/Settings & CSV Baseline Import).

- [ ] **Step 1: Implement `src/ui-tech.js`**

Field-optimized 4-step flow:
1. Gallery `1–249` quick-jump (`-10`, `-1`, numeric input, `+1`, `+10`, dropdown).
2. `PP 10 → PP 1` strip with finding alert badges.
3. Interactive Fig. 41 SVG + last-replaced summary card.
4. Action mode (`Ganti Roller` vs `Lapor Temuan / Noise`), large `Normal/Heavy` & `Baru/Refurbish` buttons with live stock hints (plus clear `0`-stock warning), 1-tap `Failure Mode` / `Symptom` chips, `Roller Lama` fate, **mandatory Confirmation Modal** (*"Apakah data yang akan disubmit sudah sesuai?"*), and Offline Queue banner with manual/auto sync.

- [ ] **Step 2: Implement `src/ui-admin.js`**

Admin tabs:
- **Helicopter View (Pareto 80:20)**: KPIs + Monthly Trend SVG + Pareto 80:20 SVG (`Gallery` / `Idler` / `Failure Mode`) + automatic 80:20 insight summary.
- **Matriks Plate & Umur**: Service-life bars grouped by removed roller (`prev_size|prev_cond`), Failure Mode counts, Gallery `1–249` × `PP 1–10` × `Idler 1–12` last-replaced matrix.
- **Heatmap 249 Gallery**: Dedicated tab with period filter (`30 / 90 / 365 / Semua`), metric filter, 249-tile grid, and detail drill-down card.
- **Backlog Temuan**: Open findings table with 1-click *Proses Ganti* shortcut.
- **Riwayat & Edit**: Search/filter, `stock_discrepancy` badge if flagged, Edit/Delete modals, **Ekspor CSV**.
- **Stok & Refurbish**: 4-bucket cards + low-stock alert + Antrean Refurbish conversion + Stock mutation form & log.
- **Akun & Pengaturan**: GAS Web App URL setup/test connection, `Users` management/display, orientation labels (`Sisi Barat` / `Sisi Timur`), and **Import CSV Baseline**.

- [ ] **Step 3: Implement `src/app.js`**

Wire login session restoration, role-based routing (`tech` -> `#view-tech`, `admin` -> `#view-admin`), Service Worker registration, `online`/`offline` listeners for automatic queue flush, and Demo-mode indicator when GAS URL isn't set yet.

---

### Task 8: End-to-End Browser Verification & Self-Check

**Files:**
- Verify: `tests/test-runner.html`
- Verify: `index.html` (both Mobile ~390px and Desktop ~1280px via `browser` subagent)

- [ ] **Step 1: Run full automated test suite in headless Chromium**

Start local PowerShell HTTP server, navigate headless Edge/Chrome to `tests/test-runner.html`, verify `TESTS_PASS` and zero failures.

- [ ] **Step 2: Visual & interactive E2E check via `browser` subagent**

Verify in live browser:
1. Login Portal renders cleanly; login as `rizal.tech` routes directly to Technician mobile view (no Admin tabs exposed).
2. Select `G 15` → `PP 1` → tap `Idler 11` on Fig. 41 → pick `Normal`, `Refurbish`, `Bearing Macet/Noise` → click Submit → **Confirmation Modal** appears → confirm → stock decrements and toast shows.
3. Logout → login as `admin.si` → verify **Helicopter View** (Trend + Pareto 80:20 SVG), **Heatmap 249 Gallery** tab, **Backlog**, **Riwayat & Edit**, **Stok & Refurbish**, and mobile responsiveness (`390px`).
