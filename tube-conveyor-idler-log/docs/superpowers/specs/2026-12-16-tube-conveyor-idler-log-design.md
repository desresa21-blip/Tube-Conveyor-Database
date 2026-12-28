# Design Document: Aplikasi Pencatatan & Maintenance Roller Tube Conveyor

**Tanggal:** 2026-12-16
**Pemilik / Target Pengguna:** Mechanical Engineer / SI (Admin) & Teknisi Lapangan

---

## 1. Intent & Latar Belakang (Why)

Sebelumnya pencatatan penggantian roller di jalur *tube conveyor* dilakukan secara manual (contoh: `P 15 sisi barat bc bawah ? -> refurbish 08/12/26`). Cara tersebut menyulitkan identifikasi nomor *idler* yang tepat, tidak menyimpan jejak tanggal penggantian terakhir per posisi, tidak menghitung umur pakai aktual (*service life*) antara roller **Baru** vs **Refurbish** maupun **Normal** vs **Heavy**, serta terpisah dari data stok.

Aplikasi ini merupakan **app-based web portal** (dengan halaman login akun terpisah sesuai peran **Teknisi** dan **Admin**) yang bisa diakses dari mana saja menggunakan **Google Drive (Google Sheets)** sebagai bank data, mengikuti standar penamaan resmi **Fig. 40** & **Fig. 41**:
- **249 Gallery** (`G 1` – `G 249`)
- **10 Partition Plate per Gallery** (`PP 1` – `PP 10`, seluruhnya aktif)
- **12 Idler per Partition Plate** (`Idler 1–6` di *Upper/Conveying Strand*, `Idler 7–12` di *Lower/Return Strand*)
- Total kapasitas aset: **29.880 posisi idler**.

---

## 2. Goals, Non-Goals, dan Anti-Goals

### Goals
1. **Portal Login Berbasis Peran (`Account/Login`):** Pengguna masuk dengan akun (`username` + `password/PIN`) sehingga Teknisi otomatis masuk ke antarmuka input HP yang ringkas, sedangkan SI/Engineer masuk ke konsol Admin lengkap (HP & Laptop).
2. **Input Lapangan Cepat + Konfirmasi Ulang:** Pemilihan Gallery (`1–249`), Partition Plate (`PP 1–PP 10`), dan ketuk diagram interaktif **Fig. 41** (lengkap dengan label arah kompas kiri/kanan), diikuti **modal konfirmasi ulang** (*"Apakah data yang akan disubmit sudah sesuai?"*) sebelum tersimpan.
3. **Transparansi Riwayat & Umur Pakai Otomatis:** Menunjukkan kapan tiap posisi idler terakhir diganti, menghitung umur pakai aktual dari selisih tanggal penggantian sebelumnya di posisi yang sama, dan mengatribusikan umur pakai tersebut ke jenis roller lama yang dilepas.
4. **Helicopter View & Analisis Pareto 80:20 (Admin):** Tampilan ringkasan eksekutif berbentuk grafik tren bulanan serta diagram **Pareto 80:20** (per Gallery, per posisi Idler 1–12, dan per penyebab kerusakan) untuk langsung menemukan ~20% titik/penyebab vital yang memicu 80% penggantian.
5. **Output Heatmap 249 Gallery (Tab Terpisah):** Peta kondisi seluruh 249 Gallery dalam satu layar untuk melihat titik aman, pantau, dan kritis/hotspot.
6. **Manajemen Stok 4 Kategori + Antrean Refurbish:** Saldo **Normal Baru, Normal Refurbish, Heavy Baru, Heavy Refurbish**, berkurang otomatis `-1` saat penggantian, peringatan batas minimum, serta antrean roller bekas (*Antrean Refurbish* vs *Scrap*).
7. **Dukungan Lapangan & Pelaporan:** **Log Temuan Inspeksi / Abnormal Noise** (backlog tanpa memotong stok), **Antrean Offline di HP** untuk area *blank spot* sinyal, serta **Ekspor CSV**.

### Non-Goals
- Bukan sistem ERP/CMMS penuh dengan *purchase order*, manajemen vendor, atau penjadwalan shift kerja SDM.
- Tidak mengintegrasikan sensor IoT/PLC secara *real-time* pada versi ini.
- Tidak memerlukan akses edit langsung bagi teknisi ke file Google Drive Admin.

### Anti-Goals
- Form input HP yang lambat atau terlalu banyak isian wajib sehingga teknisi kembali mencatat di kertas.
- File Google Sheets rusak/terhapus karena teknisi diberi izin editor langsung di Google Drive.
- Aplikasi gagal dibuka di area *blank spot* sinyal atau membutuhkan instalasi Node.js/Python di PC pengguna.

---

## 3. Constraints (Batasan Teknis & Operasional)

- **Lingkungan Tanpa Build Tool:** Mesin lokal pengguna (Windows) tidak memiliki Node.js maupun Python terpasang, sehingga frontend dibangun sebagai **aplikasi web statis mandiri** (HTML5 + CSS lokal/mandiri tanpa ketergantungan build + Vanilla JavaScript ES Modules + Service Worker PWA) agar dapat langsung dibuka, di-hosting gratis (GitHub Pages / Vercel / Cloudflare Pages), dan bekerja offline di area pabrik.
- **Skala Data 29.880 Posisi:** Spreadsheet **tidak** membuat 29.880 baris kosong di awal. Hanya transaksi aktual (*Replacements* dan *Findings*) yang disimpan dan diindeks di memori klien/Apps Script agar pembacaan tetap cepat.
- **Konektivitas Lapangan:** Area sepanjang 249 gallery rawan *blank spot*; operasi baca memakai cache `IndexedDB` dan operasi tulis memakai *offline queue* dengan `client_tx_id` idempoten.

---

## 4. Approaches Considered & Chosen Approach

| Pendekatan | Mekanisme | Trade-off | Keputusan |
|---|---|---|---|
| **1. Static Web App (PWA) + Google Apps Script API + Google Sheets** | Frontend HTML/JS responsif berkomunikasi via HTTPS `fetch` ke Google Apps Script Web App (`doGet`/`doPost`) yang membaca/menulis Google Sheets di Drive Admin. | Butuh 1 kali deploy GAS Web App dari akun Google Admin; respon ~1–2 detik per request. Namun teknisi tidak butuh akses Google Drive langsung, login akun dikelola aplikasi, aman dari salah hapus, dan bisa PWA offline. | **DIPILIH** |
| **2. Full Google Apps Script (HTML Service)** | Seluruh UI & backend dijalankan di `script.google.com`. | Tidak perlu hosting terpisah, tetapi UI terbungkus iframe Google, tidak bisa PWA offline, dan sering terhambat multi-akun Google di HP. | Ditolak |
| **3. Pure Frontend + Google Drive OAuth API** | Web statis menulis langsung file JSON/Sheet di Drive menggunakan akun Google masing-masing pengguna. | Setiap teknisi wajib diberi akses Editor ke Drive Admin (berisiko data rusak/konflik) & perlu setup Google Cloud Console. | Ditolak |

---

## 5. Arsitektur, Spesifikasi Geometri & Desain Sistem

### 5.1 Halaman Login & Kontrol Akses Berbasis Peran
- **Halaman Awal (`/Account/Login` view):** Form `Username / ID` dan `Password / PIN` (mirip portal web app korporat), menyimpan token sesi lokal (aman di-refresh maupun saat offline sementara).
- **Peran `Teknisi`:** Setelah login langsung masuk ke tampilan input HP. Dapat input penggantian, lapor temuan, melihat status terakhir diganti, melihat backlog & riwayat terbaru, serta sinkronisasi offline. Tidak dapat mengedit/menghapus histori atau mengubah stok.
- **Peran `Admin` (SI / Mechanical Engineer):** Setelah login masuk ke Konsol Admin (**Helicopter View & Pareto 80:20**, Matriks Plate & Umur, Heatmap 249 Gallery, Backlog Temuan, Riwayat & Edit + Ekspor CSV, Stok & Antrean Refurbish, Manajemen Akun & Settings), serta dapat beralih ke mode Input Lapangan bila perlu.

### 5.2 Spesifikasi Koordinat Fig. 40 & Fig. 41 (Wajib Konsisten di SVG)
- **Struktur Gallery & Partition Plate:** `G 1` s/d `G 249`; tiap Gallery berisi `PP 1` s/d `PP 10` (seluruhnya aktif, strip tampilan diurutkan `PP 10 → PP 1` mengikuti arah *conveying* `a`).
- **Diagram Fig. 41 (Dua Hexagon Vertikal):**
  - **Upper Strand (*Conveying*, panah `a`):** Idler `1–6` tersusun searah jarum jam mulai posisi jam 12: `1` (atas horizontal), `2` (kanan atas), `3` (kanan bawah), `4` (bawah horizontal), `5` (kiri bawah), `6` (kiri atas).
  - **Lower Strand (*Return*, panah `b`):** Idler `7–12` tersusun searah jarum jam mulai posisi jam 12: `7` (atas horizontal), `8` (kanan atas), `9` (kanan bawah), `10` (bawah horizontal), `11` (kiri bawah), `12` (kiri atas).
  - Sisi kiri (`5, 6, 11, 12`) dan sisi kanan (`2, 3, 8, 9`) menampilkan label orientasi kompas dari `Settings` (default: `Sisi Barat` dan `Sisi Timur`).

### 5.3 Skema Google Sheets (Bank Data di Google Drive)
1. **`Users`**: `username`, `password_hash`, `full_name`, `role` (`tech`|`admin`), `active` (`TRUE`|`FALSE`).
2. **`Replacements`**: `id`, `client_tx_id`, `created_at`, `date`, `gallery` (1–249), `pp` (1–10), `idler` (1–12), `size` (`Normal`|`Heavy`), `cond` (`Baru`|`Refurbish`), `prev_size`, `prev_cond`, `life_days`, `failure_mode`, `old_fate` (`Antrean Refurbish`|`Scrap`), `tech`, `note`, `stock_discrepancy`, `updated_at`.
3. **`Findings`**: `id`, `client_tx_id`, `created_at`, `date`, `gallery`, `pp`, `idler`, `symptom`, `priority` (`Pantau`|`Segera Ganti`), `status` (`Open`|`Selesai`), `resolved_replacement_id`, `tech`, `note`.
4. **`Stock_Current`**: `category` (`Normal|Baru`, `Normal|Refurbish`, `Heavy|Baru`, `Heavy|Refurbish`), `qty`, `min_threshold`.
5. **`Refurb_Queue`**: `size` (`Normal`|`Heavy`), `qty`.
6. **`Stock_Logs`**: `id`, `date`, `category`, `delta`, `ref_type`, `note`, `actor`.
7. **`Settings`**: `key`, `value` (`total_galleries=249`, `total_pps=10`, `left_label=Sisi Barat`, `right_label=Sisi Timur`).

### 5.4 Alur Utama & Perilaku Fitur
1. **Konfirmasi Ulang Sebelum Submit:**
   - Baik untuk **Ganti Roller** maupun **Lapor Temuan**, menekan tombol Submit selalu memunculkan **Modal Konfirmasi** yang menampilkan ringkasan lengkap (`Tindakan`, `Lokasi G · PP · Idler`, `Ukuran & Kondisi`, `Penyebab/Gejala`, `Status Roller Lama`, `Tanggal`, `Catatan`) dengan pertanyaan eksplisit *"Apakah data yang akan disubmit sudah sesuai?"* dan dua opsi: **Periksa Ulang** atau **Ya, Sudah Sesuai**.
2. **Kalkulasi & Atribusi Umur Pakai (`life_days`):**
   - Apps Script (menggunakan `LockService.getScriptLock()`) mencari penggantian sebelumnya pada `(gallery, pp, idler)` yang sama, menghitung `life_days = date - prev.date`, dan mencatat `prev_size` serta `prev_cond` dari roller yang dilepas.
   - Statistik perbandingan umur pakai (**Normal vs Heavy** dan **Baru vs Refurbish**) dikelompokkan berdasarkan **`prev_size` dan `prev_cond`** (roller yang baru selesai masa pakainya), bukan roller baru yang baru dipasang.
3. **Helicopter View (Grafik Tren & Pareto 80:20):**
   - Grafik Batang Bertumpuk (*Stacked Bar*) Tren Penggantian Bulanan (`Baru` vs `Refurbish` / `Normal` vs `Heavy`).
   - Diagram **Pareto 80:20** (batang frekuensi terurut menurun + kurva garis persentase kumulatif + garis batas `80%`) dengan pilihan dimensi: **Per Gallery (`G 1–249`)**, **Per Posisi Idler (`1–12`)**, dan **Per Penyebab Kerusakan (*Failure Mode*)**, disertai ringkasan otomatis item vital penyumbang ~80% penggantian.
4. **Output Heatmap 249 Gallery:**
   - Grid 249 sel (`G 1`–`G 249`) dengan filter rentang & periode waktu (`30 hari / 90 hari / 365 hari / Semua`) serta detail drill-down per Gallery ke matriks `PP 1–10` × `Idler 1–12`.
5. **Offline-First PWA & Ekspor CSV:**
   - Aset frontend & stylesheet dibundel lokal (tanpa CDN eksternal) dengan Service Worker + cache `IndexedDB` sehingga tetap bisa dibuka dan digunakan di area *blank spot*, serta tombol **Ekspor CSV** (UTF-8 BOM) pada Riwayat Admin.

---

## 6. Calls Made & What's Left to the Builder

### Keputusan Desain yang Ditetapkan (Silakan Koreksi Jika Ada yang Berbeda)
1. **Kebijakan Stok 0 & Sinkronisasi Offline:** Agar fakta pemasangan fisik di lapangan tidak pernah hilang, pengajuan yang berasal dari *offline queue* (atau kondisi darurat bila disetujui) **tetap disimpan** meski stok sistem tercatat `0`—saldo stok diizinkan minus sementara dan ditandai `stock_discrepancy = TRUE` agar Admin segera melakukan penyesuaian/opname stok. Saat *online*, UI menampilkan peringatan jelas jika stok `0` sebelum konfirmasi.
2. **Aturan Ambang Merah Heatmap 249 Gallery:** Secara default memakai periode dapat dipilih (`30 / 90 / 365 hari / Semua`, default `90 hari`), dengan status **Kritis (Merah)** jika terdapat temuan aktif berprioritas `Segera Ganti` **atau** frekuensi penggantian `>= 3x` di Gallery tersebut dalam periode terpilih (atau `>= 2x` di titik Idler yang sama).
3. **Baseline Data Awal & Impor:** Seluruh 29.880 posisi dimulai dari nol transaksi, namun disediakan fitur **Import CSV Baseline** di tab Pengaturan Admin jika sewaktu-waktu Anda ingin mengunggah tanggal komisioning awal atau riwayat Excel lama.
4. **Akun Login Individual:** Menggunakan tab `Users` di Google Sheets (bukan hanya 1 PIN bersama) sehingga nama teknisi/admin otomatis terekam di setiap transaksi dan Admin dapat menonaktifkan akun kapan saja.
5. **Atribusi Umur Pakai ke Roller Lama (`prev_size`, `prev_cond`):** Memastikan statistik umur pakai Baru vs Refurbish akurat secara teknik mesin.

### Diserahkan ke Builder (Tahap Rencana & Implementasi)
- Struktur file proyek statis (`index.html`, `app.js`, `charts.js`, `styles.css`, `sw.js`, `gas/Code.gs`, dan `README.md` panduan setup Google Sheets + Apps Script + hosting gratis).
- Desain detail CSS mandiri (pengganti Tailwind CDN agar 100% offline-ready), skema hash password/PIN sisi klien-server untuk Apps Script, serta pengujian fungsi kalkulasi umur pakai, Pareto 80:20, mutasi stok, dan antrean offline.
