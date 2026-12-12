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

Data aplikasi tetap tersimpan lokal di perangkat dan bisa digunakan tanpa Supabase. Sinkronisasi antarperangkat bersifat opsional: setelah masuk akun, perubahan tersinkron saat online dan saat aplikasi kembali aktif; tombol **Sinkronkan Sekarang** tetap tersedia. Instalasi baru dimulai dengan jadwal, transaksi, tugas, kebiasaan, dan catatan kosong; contoh data hanya dimuat jika pengguna memilihnya.

### AI untuk mengisi jadwal dari gambar

Fitur ini mengirim gambar jadwal ke Google Gemini hanya setelah pengguna memilih gambar dan meminta analisis. Aplikasi tidak menyimpan gambar dan meminta Gemini memproses permintaan tanpa menyimpan interaksi (`store: false`); pemrosesan tetap tunduk pada kebijakan layanan Google. Jadwal hasil analisis ditampilkan untuk ditinjau sebelum ditambahkan atau dipakai memperbarui mata kuliah yang cocok. Gunakan hanya gambar JPG, PNG, atau WebP hingga 6 MB.

1. Buat API key di [Google AI Studio](https://aistudio.google.com/apikey).
2. Buat akun di aplikasi, salin UUID akun dari **Supabase Dashboard → Authentication → Users**, lalu deploy fungsi dan simpan key serta UUID sebagai secret Supabase. Ini membatasi pemakaian API AI hanya ke akun yang diizinkan. Jangan masukkan key ke `.env`, source code, atau GitHub:
   ```bash
   supabase link --project-ref PROJECT_REF_ANDA
   supabase secrets set GEMINI_API_KEY="TEMPEL_API_KEY" GEMINI_ALLOWED_USER_IDS="UUID_AKUN_SUPABASE"
   supabase functions deploy analyze-schedule-image
   ```
3. Masuk ke akun sinkronisasi di aplikasi. Fitur analisis AI membutuhkan koneksi internet, konfigurasi Supabase, dan akun Supabase; data aplikasi lain tetap lokal kecuali pengguna memilih sinkronisasi.

### Catat transaksi dari notifikasi Android

APK menyertakan layanan notifikasi Android untuk aplikasi bank dan e-wallet yang ada dalam whitelist di `src-tauri/android/FinanceNotificationListenerService.kt`. Setelah instalasi, aktifkan izin **Setelan Android → Akses aplikasi khusus → Akses notifikasi → DaelyCampus**. Aplikasi hanya memproses notifikasi transaksi yang didukung, bukan login atau pembacaan saldo langsung dari bank. Transaksi masuk sebagai **perlu ditinjau** secara default; konfirmasi transaksinya untuk memperbarui saldo. Pastikan saldo awal akun benar, dan gunakan impor CSV atau rekonsiliasi saldo jika notifikasi tidak tersedia atau terlewat.

---

## (B) Cara Build & Unduh `.exe` (Windows) dan `.apk` (Android) via GitHub Actions

Anda tidak perlu meng-install Android Studio atau Rust secara lokal untuk mendapatkan installer native:

1. Push repositori ini ke akun GitHub Anda.
2. (Opsional untuk Cloud Sync) Masuk ke **Settings → Secrets and variables → Actions** di repositori GitHub, tambahkan:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   Nilai ini dipakai APK untuk sinkronisasi antarperangkat. Untuk AI jadwal, simpan `GEMINI_API_KEY` di **Supabase Edge Function Secrets**, bukan di GitHub Actions atau APK.
   - `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEY_PASSWORD`, dan `ANDROID_KEY_ALIAS` dipakai untuk menandatangani APK release; secrets ini sudah disiapkan di repo ini dan jangan dihapus atau diganti, agar update berikutnya tetap diterima Android.
3. Buka tab **Actions** → pilih workflow **Build DaelyCampus (Windows & Android)** → klik **Run workflow**.
4. Tunggu proses selesai (±5–10 menit), lalu unduh hasil build di bagian **Artifacts**:
   - `daelycampus-windows` → berisi installer `.exe` (NSIS) dan `.msi`.
   - `daelycampus-android-release-apk` → berisi APK release bertanda tangan tetap untuk sideload di HP Android; belum dipublikasikan di Play Store. Setelah APK pertama dengan kunci tetap terpasang, unduh APK baru dan buka untuk memperbarui tanpa uninstall. Naikkan `version` di `src-tauri/tauri.conf.json` sebelum setiap build update.

Workflow CI membuat APK universal ARM 32/64-bit dengan NDK r28 untuk kompatibilitas perangkat Android 16 KB, lalu memeriksa alignment library native sebelum mengunggahnya. Jika membangun APK debug sendiri, jalankan `npx tauri android init`, lalu `python src-tauri/android/integrate_android.py` dan `npx tauri android build --apk --target aarch64 --debug`; APK lokal tersebut tidak memakai kunci release dan tidak dapat memperbarui APK CI.

> APK lama yang dibangun sebelum kunci release tetap digunakan tidak dapat diperbarui langsung karena tanda tangannya berbeda. Untuk migrasi pertama, uninstall APK lama lalu pasang APK baru; data lokal yang belum disinkronkan akan terhapus. Peringatan Play Protect masih dapat muncul untuk aplikasi sideload yang belum diterbitkan melalui Play Store.

---

## (C) Alternatif 5 Menit: Auto-Catat Notifikasi GoPay / SeaBank via MacroDroid → Supabase Edge Function

Jika tidak ingin memberi DaelyCampus akses notifikasi Android, Anda bisa menghubungkan notifikasi e-wallet/bank di HP Android menggunakan **MacroDroid** melalui Supabase Edge Function `macrodroid-webhook`.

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
