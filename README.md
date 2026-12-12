# DaelyCampus — Produktivitas Harian Mahasiswa (Windows & Android)

Aplikasi produktivitas harian mahasiswa berbasis **React 19 + TypeScript + Tailwind CSS + Tauri v2** dengan arsitektur **Offline-First (IndexedDB)** dan sinkronisasi dua arah **Laptop ↔ HP via Supabase**.

## Fitur Utama
- **Hari Ini (Dashboard):** Kelas berjalan/berikutnya, Top 3 Prioritas, Strip Habit + streak, dan angka **Aman Belanja Hari Ini**.
- **Quick Capture (`+` di HP / `Ctrl + K` di Laptop):** Catat Transaksi, Tugas, atau Catatan dalam < 5 detik.
- **Jadwal Kuliah & Absensi:** Grid mingguan (Desktop) & tab harian (HP), tracker `Hadir/Izin/Sakit/Alfa` dengan batas ketidakhadiran otomatis + notifikasi pengingat lokal.
- **Tugas, Praktikum & Deadline:** Toggle **List / Kanban**, subtugas checklist, badge countdown (`Terlewat`, `Hari Ini`, `Besok`, `H-3`).
- **Dompet Multi-Akun & Auto-Catat:** Preset `SeaBank`, `GoPay`, `DANA`, `OVO`, `ShopeePay`, `Bank Lain`, `Tunai`; transfer antar dompet dengan biaya admin terpisah; rekonsiliasi saldo; **Tempel Teks Notifikasi / Struk**; **Aturan & Sandbox Parser Notifikasi**; serta **Import CSV Mutasi** dengan deteksi duplikat.
- **Habit & Rutinitas:** Streak aktif, rekor terpanjang, dan heatmap 28 hari.
- **Focus Mode:** Timer Pomodoro/Deep Work berbasis timestamp akurat + `Screen Wake Lock API` + notifikasi selesai.
- **Catatan Cepat:** Checklist Markdown interaktif dan konversi 1-klik ke Tugas.

---

## Menjalankan Secara Lokal (Browser / Dev)

```bash
npm install
npm run dev
```

Jika `.env` belum diisi, aplikasi otomatis berjalan dalam **Mode Lokal** (tersimpan permanen di IndexedDB browser/WebView).

Verifikasi kualitas:
```bash
npx tsc --noEmit
npm test
npm run build
```

---

## (A) Cara Setup Supabase & `.env` (Sinkronisasi Laptop ↔ HP)

1. Buat proyek gratis di [supabase.com](https://supabase.com).
2. Buka menu **SQL Editor** di dashboard Supabase, lalu copy-paste seluruh isi file `supabase/schema.sql` dan klik **Run**.
3. Buka **Project Settings → API**, salin **Project URL** dan **anon public key**.
4. Salin `.env.example` menjadi `.env` di root proyek lalu isi:
   ```env
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
   ```
5. Buka aplikasi DaelyCampus → tab **Pengaturan** → daftar/masuk akun email yang sama di Laptop dan HP → klik **Sinkronkan Sekarang**.

---

## (B) Cara Build & Unduh `.exe` (Windows) dan `.apk` (Android) via GitHub Actions

Anda tidak perlu meng-install Android Studio atau Rust secara lokal untuk mendapatkan installer native:

1. Push repositori ini ke akun GitHub Anda.
2. (Opsional untuk Cloud Sync) Masuk ke **Settings → Secrets and variables → Actions** di repositori GitHub, tambahkan:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Buka tab **Actions** → pilih workflow **Build DaelyCampus (Windows & Android)** → klik **Run workflow**.
4. Tunggu proses selesai (±5–10 menit), lalu unduh hasil build di bagian **Artifacts**:
   - `daelycampus-windows` → berisi installer `.exe` (NSIS) dan `.msi`.
   - `daelycampus-android-apk` → berisi file `.apk` siap install di HP Android.

---

## (C) Alternatif 5 Menit: Auto-Catat Notifikasi GoPay / SeaBank via MacroDroid → Supabase Edge Function

Selain memakai `src-tauri/android/FinanceNotificationListenerService.kt` (untuk build native kustom), Anda bisa menghubungkan notifikasi e-wallet/bank di HP Android secara instan dalam 5 menit menggunakan **MacroDroid** melalui Supabase Edge Function `macrodroid-webhook`.

Keunggulan jalur Edge Function ini:
- Menggunakan header statis **`x-webhook-secret`** (tidak terkena expired JWT 1 jam seperti REST API Supabase biasa).
- Teks notifikasi (`raw_text`) **langsung di-parse otomatis** menggunakan aturan `notifParser` (baik di Edge Function maupun saat sinkronisasi di frontend), sehingga `amount`, `type`, `merchant`, `category`, dan `account_id` langsung terisi di antrean **`Perlu Konfirmasi` (`pending_review`)**.
- Dilengkapi filter keamanan anti-OTP (notifikasi berisi `OTP`, `kode verifikasi`, atau `PIN` otomatis dibuang) dan anti-duplikat (±2 menit).

### Langkah 1 — Deploy Edge Function & Set Secrets di Supabase

Pastikan sudah login [Supabase CLI](https://supabase.com/docs/guides/cli) lalu jalankan dari root proyek:

```bash
# 1. Hubungkan ke proyek Supabase Anda
supabase link --project-ref <PROJECT_REF>

# 2. Buat secret statis untuk MacroDroid & tentukan UUID user akun DaelyCampus Anda
#    (UUID user bisa disalin dari Supabase Dashboard -> Authentication -> Users)
supabase secrets set \
  MACRODROID_WEBHOOK_SECRET="ganti-dengan-secret-panjang-acak-anda" \
  MACRODROID_TARGET_USER_ID="<USER_UUID_ANDA>"

# 3. Deploy Edge Function (verify_jwt sudah dinonaktifkan di supabase/config.toml)
supabase functions deploy macrodroid-webhook --no-verify-jwt
```

> Catatan: `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` otomatis disediakan oleh runtime Supabase Edge Functions, jadi tidak perlu diset manual.

### Langkah 2 — Konfigurasi MacroDroid di HP Android

1. Install **MacroDroid** di HP Android dan berikan izin **Akses Notifikasi**.
2. Buat Macro baru:
   - **Trigger:** `Device Events → Notification → Notification Received` → pilih aplikasi: **GoPay, SeaBank, DANA, OVO, ShopeePay, BCA mobile, myBCA, Livin' by Mandiri, BRImo**.
   - **Constraint (Keamanan):** `Notification Text` **Excludes** `OTP`, `kode verifikasi`, dan `rahasia`.
   - **Action:** `Web Interactions → HTTP Request (POST)`:
     - **URL:** `https://<PROJECT_REF>.supabase.co/functions/v1/macrodroid-webhook`
     - **Content-Type:** `application/json`
     - **Custom Header:**
       - `x-webhook-secret`: `<MACRODROID_WEBHOOK_SECRET_ANDA>`
     - **Request Body (JSON):**
       ```json
       {
         "app_name": "[not_app_name]",
         "title": "[not_title]",
         "text": "[not_text]",
         "occurred_at": "[year]-[month_digit]-[dayofmonth]T[hour]:[minute]:00+07:00"
       }
       ```
3. Simpan Macro. Setiap kali notifikasi pembayaran/transfer masuk di HP, Edge Function langsung mengekstrak nominal, merchant, tipe, kategori, dan dompetnya, lalu memasukkannya ke antrean **Perlu Konfirmasi** pada tab **Dompet** DaelyCampus (otomatis muncul di HP & Laptop saat sinkronisasi).

### Langkah 3 — Uji Webhook dari Laptop (Opsional)

Anda dapat menguji Edge Function langsung dari terminal Windows PowerShell sebelum menyalakan MacroDroid:

```powershell
Invoke-RestMethod -Method Post `
  -Uri "https://<PROJECT_REF>.supabase.co/functions/v1/macrodroid-webhook" `
  -Headers @{
    "Content-Type"     = "application/json"
    "x-webhook-secret" = "ganti-dengan-secret-panjang-acak-anda"
  } `
  -Body '{
    "app_name": "GoPay",
    "title": "Pembayaran berhasil",
    "text": "Pembayaran QRIS sebesar Rp18.500 di Kopi Kenangan Margonda berhasil.",
    "occurred_at": "2026-12-12T09:15:00+07:00"
  }'
```
