# Tube Conveyor Roller Log — Tube-Conveyor-Database

Aplikasi web PWA (*offline-ready*, tanpa Node.js/build tools) untuk pencatatan penggantian & inspeksi idler **249 Gallery × 10 Partition Plate × 12 Idler** (mengikuti **Fig. 40 & Fig. 41**), dengan bank data **Google Sheets di Google Drive** melalui **Google Apps Script**.

- **Hosting (GitHub Pages):** `https://desresa21-blip.github.io/Tube-Conveyor-Database/`
- **Backend Google Apps Script (Aktif):** `https://script.google.com/macros/s/AKfycbwXODSMmDVAmAZl8ZfwG_HdDV5CbCFT4HFGPA-PjgZ_HYl29yobRr6h_-TtN7oL4PCS/exec`

*(URL backend di atas sudah terpasang sebagai default di `src/config.js`, sehingga perangkat teknisi/admin langsung terhubung otomatis tanpa perlu menempel URL manual.)*

## Fitur Utama

1. **Halaman Login Berbasis Peran (`Teknisi` / `Admin`):**
   - Akun Teknisi otomatis masuk ke tampilan input HP yang ramah lapangan (tombol sentuh besar, navigasi Gallery cepat, diagram Fig. 41 interaktif, mode offline).
   - Akun Admin (SI/Engineer) masuk ke konsol lengkap di HP & Laptop.
2. **Alur Input Lapangan + Konfirmasi Ulang:**
   - Pilih Gallery (`G 1–G 249`), Partition Plate (`PP 1–PP 10`), ketuk nomor **Idler 1–12** pada diagram Fig. 41.
   - Mode **Ganti Roller** (`Normal/Heavy`, `Baru/Refurbish`, tag penyebab kerusakan, status roller lama `Antrean Refurbish / Scrap`) atau **Lapor Temuan / Abnormal Noise** (backlog tanpa memotong stok).
   - Wajib melalui **Modal Konfirmasi Ulang** sebelum data disimpan.
3. **Konsol Admin SI/Engineer:**
   - **Helicopter View (Pareto 80:20):** Grafik tren bulanan & diagram Pareto 80:20 per Gallery, per Idler, atau per Penyebab Kerusakan.
   - **Matriks Plate & Umur Pakai:** Kapan tiap idler terakhir diganti, serta statistik umur pakai aktual yang otomatis diatribusikan ke jenis roller lama yang dilepas.
   - **Heatmap 249 Gallery (Terpisah):** Peta kondisi seluruh 249 Gallery dengan filter periode (`30 / 90 / 365 hari / Semua`).
   - **Stok 4 Kategori & Antrean Refurbish**, **Riwayat & Edit + Ekspor CSV**, serta **Import CSV Baseline**.

---

## Panduan Menghubungkan ke Google Drive (Sekali Setup)

1. Buka [Google Drive](https://drive.google.com) menggunakan akun Google Admin (SI/Engineer), lalu buat **Google Sheets** baru (misal beri nama `Tube Conveyor Roller Database`).
2. Di Google Sheets tersebut, klik menu **Extensions → Apps Script**.
3. Hapus kode default, lalu salin seluruh isi file `gas/Code.gs` ke editor Apps Script dan klik **Save**.
4. Di dropdown fungsi bagian atas editor, pilih `setupInitialSheet` lalu klik **Run** (izinkan akses saat diminta Google). Ini otomatis membuat 7 tab (`Users`, `Replacements`, `Findings`, `Stock_Current`, `Refurb_Queue`, `Stock_Logs`, `Settings`) beserta akun awal:
   - Admin: `admin.si` / `admin123`
   - Teknisi: `rizal.tech` / `123456` dan `andi.tech` / `123456`
   *(Segera ubah password di tab `Users` atau menu Pengaturan Akun aplikasi!)*
5. Klik **Deploy → New deployment**:
   - Type: **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
6. Salin **Web app URL** (`https://script.google.com/macros/s/.../exec`).
7. Hosting seluruh isi folder aplikasi (`index.html`, `styles.css`, `manifest.webmanifest`, `sw.js`, `src/`) secara gratis di **GitHub Pages**, **Cloudflare Pages**, atau **Vercel**.
8. Buka aplikasi, login sebagai Admin (`admin.si`), masuk ke tab **Akun & Drive**, tempelkan **Web app URL** tadi lalu klik **Simpan & Hubungkan**.

> **Mode Demo Lokal:** Sebelum Web App URL diisi, aplikasi berjalan dalam **Mode Demo Lokal** menggunakan penyimpanan browser sehingga dapat langsung diuji coba penuh.
