# PRD: TSW MECHANIC APP (Kasus Nyata Operasional)

## 1. Ringkasan Produk
- **Nama Aplikasi:** `TSW MECHANIC APP`
- **Organisasi:** PT THREE SIX WORLD
- **Nama Database:** `tsw_database_mekanik` (MySQL XAMPP lokal port `3306`, dirancang agar dapat dimigrasikan ke server online tanpa mengubah struktur inti aplikasi)
- **Target Platform:** Aplikasi Mobile (Android & iOS) via React Native + Expo, didukung REST API Backend via Next.js App Router (TypeScript)
- **Tujuan Produk:** Menyediakan aplikasi operasional lapangan dan administrasi mekanik yang akurat untuk mencatat pekerjaan mekanik secara *real-time* (timer `Start` & `Finish` + durasi jam/menit/detik), dokumentasi foto `Before` dan `After` langsung dari kamera dengan kontrol izin galeri dari admin, pengelolaan master data karyawan/mesin/divisi, pemantauan lokasi di peta (Maps), grafik performa karyawan, serta rekapan mingguan, bulanan, tahunan, dan per karyawan dengan fitur export Excel dan PDF.

## 2. Tech Stack & Struktur Folder
Workspace target: `D:\tsw-project\app-basis\tsw-aplikasi-mekanik`

1. **`/backend` (Next.js App Router - TypeScript strict)**
   - **REST API:** Route Handlers di `src/app/api/...` dengan header CORS yang memadai agar dapat diakses dari perangkat mobile di jaringan lokal maupun server online.
   - **Database & ORM:** MySQL (`tsw_database_mekanik`) menggunakan `drizzle-orm/mysql2`, `drizzle-kit`, dan connection pool `mysql2/promise` yang di-cache agar aman saat *hot-reload*.
   - **Autentikasi & Validasi:** JWT (`jose`), hashing password (`bcryptjs`), dan validasi skema (`zod`).
   - **Penyimpanan Foto & Export:** Penyimpanan file foto (`Before` & `After`) secara terstruktur serta endpoint export data ke format Excel dan PDF.

2. **`/mobile` (React Native + Expo - TypeScript strict)**
   - **Routing:** Expo Router (`app/...`).
   - **HTTP Client:** `fetch` wrapper terpusat di `src/api/client.ts` yang membaca base URL dari `process.env.EXPO_PUBLIC_API_URL`.
   - **Penyimpanan Sesi & Draft Lokal:** `expo-secure-store` untuk token JWT & sesi pengguna, serta penyimpanan lokal untuk *draft* laporan yang sedang berjalan (menjaga `startTime`, `finishTime`, foto `Before`/`After`, dan isian form tetap aman jika koneksi terputus atau aplikasi keluar sebelum dikirim).
   - **Kamera, Galeri & Lokasi:** Modul kamera Expo untuk pembukaan kamera langsung pada `Before` dan `After`, pembatasan akses galeri berdasarkan izin `allowGalleryUpload` dari Admin, serta modul lokasi Expo untuk pembaruan posisi sesuai izin `allowLocationTracking`.
   - **Styling:** `StyleSheet` dan sistem tema/warna terpusat.

## 3. Skema Database (`tsw_database_mekanik`)
Definisikan skema memakai Drizzle ORM (`src/db/schema.ts`), konfigurasi migrasi (`drizzle.config.ts`), dan script seed (`npm run db:seed`) yang membuat akun awal (`admin` dan `mekanik`), divisi contoh, mesin contoh, dan data laporan contoh agar dashboard & rekapan langsung bisa diuji.

1. **`divisions`**
   - `id`: `int` (PK, Auto Increment)
   - `namaDivisi` (`nama_divisi`): `varchar(100)` (Unique, Not Null)
   - `keterangan`: `text` (Nullable)
   - `createdAt` (`created_at`): `timestamp` (Default `CURRENT_TIMESTAMP`)

2. **`users`**
   - `id`: `int` (PK, Auto Increment)
   - `nomorKaryawan` (`nomor_karyawan`): `varchar(50)` (Unique, Not Null)
   - `nama`: `varchar(100)` (Not Null)
   - `passwordHash` (`password_hash`): `varchar(255)` (Not Null)
   - `role`: `enum('admin', 'mekanik')` (Default `'mekanik'`, Not Null)
   - `divisionId` (`division_id`): `int` (FK -> `divisions.id`, Nullable)
   - `allowGalleryUpload` (`allow_gallery_upload`): `boolean` / `int` (Default `false`, Not Null — izin upload foto dari galeri)
   - `allowLocationTracking` (`allow_location_tracking`): `boolean` / `int` (Default `true`, Not Null — izin pelacakan lokasi)
   - `lastLatitude` (`last_latitude`): `varchar(50)` (Nullable)
   - `lastLongitude` (`last_longitude`): `varchar(50)` (Nullable)
   - `lastLocationAt` (`last_location_at`): `datetime` (Nullable)
   - `createdAt` (`created_at`): `timestamp` (Default `CURRENT_TIMESTAMP`)

3. **`machines`**
   - `id`: `int` (PK, Auto Increment)
   - `kodeMesin` (`kode_mesin`): `varchar(50)` (Unique, Not Null)
   - `namaMesin` (`nama_mesin`): `varchar(100)` (Not Null)
   - `divisionId` (`division_id`): `int` (FK -> `divisions.id`, Nullable)
   - `merkTipe` (`merk_tipe`): `varchar(100)` (Nullable)
   - `status`: `enum('normal', 'rusak', 'maintenance')` (Default `'normal'`, Not Null)
   - `updatedAt` (`updated_at`): `timestamp` (Default `CURRENT_TIMESTAMP` On Update `CURRENT_TIMESTAMP`)

4. **`work_reports`**
   - `id`: `int` (PK, Auto Increment)
   - `userId` (`user_id`): `int` (FK -> `users.id`, Not Null)
   - `nomorKaryawan` (`nomor_karyawan`): `varchar(50)` (Not Null)
   - `divisionId` (`division_id`): `int` (FK -> `divisions.id`, Nullable)
   - `machineId` (`machine_id`): `int` (FK -> `machines.id`, Not Null)
   - `namaPelapor` (`nama_pelapor`): `varchar(100)` (Not Null)
   - `kerusakan`: `text` (Not Null)
   - `keteranganTambahan` (`keterangan_tambahan`): `text` (Nullable)
   - `startTime` (`start_time`): `datetime` (Nullable)
   - `finishTime` (`finish_time`): `datetime` (Nullable)
   - `durationSeconds` (`duration_seconds`): `int` (Nullable)
   - `photoBeforeUrl` (`photo_before_url`): `varchar(255)` (Nullable)
   - `photoAfterUrl` (`photo_after_url`): `varchar(255)` (Nullable)
   - `photoSource` (`photo_source`): `enum('camera', 'gallery', 'mixed')` (Default `'camera'`, Not Null)
   - `latitude`: `varchar(50)` (Nullable)
   - `longitude`: `varchar(50)` (Nullable)
   - `status`: `enum('draft', 'in_progress', 'selesai')` (Default `'in_progress'`, Not Null)
   - `createdAt` (`created_at`): `timestamp` (Default `CURRENT_TIMESTAMP`)

## 4. Peran Pengguna & Hak Akses
- **Mekanik / Karyawan (`mekanik`):**
  - Login dengan **Nomor Karyawan** dan **Password** yang diberikan oleh Admin Mekanik.
  - Melihat identitas karyawan sendiri (Nama, Nomor Karyawan, Divisi Pegawai, serta status izin galeri & lokasi).
  - Mengisi dan mengirim laporan kerja mekanik lengkap dengan timer real-time, foto `Before` & `After`, dan koordinat lokasi saat aktif/mengirim laporan.
  - Melihat riwayat laporan miliknya sendiri.
- **Admin Mekanik (`admin`):**
  - Mengelola data karyawan: tambah manual, import dari Excel dengan **fitur memilih siapa saja yang akan dimasukkan** sebelum disimpan, serta mengatur izin upload galeri, izin tracking lokasi, dan password/status akun.
  - Mengelola master data pilihan: **Mesin dipilih** (tambah, edit, hapus) dan **Divisi pegawai** (tambah, edit, hapus).
  - Memantau lokasi karyawan di **Maps**.
  - Melihat **grafik performa karyawan**.
  - Melihat **rekapan mingguan, bulanan, tahunan, dan per karyawan**, serta melakukan **export data ke Excel dan PDF**.

## 5. Spesifikasi Alur & Layar Aplikasi

### A. Halaman Login
- Input **Nomor Karyawan** dan **Password** (diberikan oleh Admin Mekanik).
- Indikator loading, pesan error yang jelas, dan penyimpanan sesi aman.

### B. Halaman Identitas & Halaman Kerja Karyawan (Mekanik)
- **Identitas Karyawan:** Menampilkan **Nama Mekanik/Karyawan**, **Nomor Karyawan**, dan **Divisi Pegawai** yang terisi otomatis saat login.
- **Tanggal Real-Time:** Menampilkan tanggal & jam real-time yang terupdate otomatis.
- **Form Kerja:**
  - **Nama Mekanik/Karyawan** (otomatis terisi dari akun login).
  - **Divisi Pegawai** (otomatis terisi dari akun login).
  - **Mesin dipilih** (pilihan dari master data mesin).
  - **Kerusakan** (uraian kerusakan/pekerjaan).
  - **Nama Pelapor** (input nama pelapor).
  - **Keterangan tambahan** (catatan opsional).
- **Timer Start & Finish + Durasi:**
  - Tombol **Start** merekam waktu mulai aktual saat ditekan dan menjalankan timer real-time.
  - Tombol **Finish** merekam waktu selesai aktual dan menghentikan timer.
  - Menampilkan **lama pengerjaan** dari `Start` sampai `Finish` dalam format **jam, menit, detik** (`JJ:MM:DD` / `X jam Y menit Z detik`).
- **Foto Before & Foto After (Kamera Langsung + Izin Galeri dari Admin):**
  - Tombol ambil **Foto Before** dan **Foto After** langsung membuka **kamera** (bukan galeri) agar foto diambil langsung di lokasi kerja.
  - Tombol **Upload dari Galeri** hanya dapat digunakan jika **diizinkan oleh Admin** (`allowGalleryUpload = true`); bila tidak diizinkan, akses galeri diblokir dengan informasi yang jelas.
- **Draft Lokal & Tombol Kirim:**
  - Menyimpan progres draft secara lokal agar tidak hilang jika koneksi putus atau aplikasi keluar sebelum kirim.
  - Tombol **Kirim** mengunggah foto, menyertakan posisi lokasi (jika diizinkan), dan menyimpan laporan ke database.

### C. Halaman Admin Mekanik
- **Kelola Karyawan (Manual & Import Excel Selektif):**
  - Tambah karyawan secara manual.
  - Import data via Excel: tampilkan daftar hasil bacaan file Excel dengan **checkbox pilih karyawan/baris mana saja yang ingin dimasukkan**, lalu impor hanya data yang dipilih.
- **Kelola Master Pilihan:**
  - Tambah, edit, dan hapus daftar **Mesin dipilih**.
  - Tambah, edit, dan hapus daftar **Divisi pegawai**.
- **Tracking Lokasi (Maps):**
  - Menampilkan peta lokasi karyawan beserta informasi waktu pembaruan terakhir dan status/divisi.
- **Grafik Performa Karyawan:**
  - Grafik visual performa per karyawan (misalnya jumlah pekerjaan selesai dan rata-rata durasi pengerjaan).
- **Rekapan & Export (Excel & PDF):**
  - **Rekapan Mingguan**, **Bulanan**, **Tahunan**, dan **Rekapan per Karyawan**.
  - Tombol **Export Excel** dan **Export PDF** untuk mengunduh/membagikan hasil rekapan.

## 6. Endpoint REST API Inti (`/backend/src/app/api`)
Lindungi seluruh endpoint selain login dengan verifikasi JWT (`Authorization: Bearer <token>`) dan cek hak akses role (`admin` vs `mekanik`), serta sertakan header CORS dan `Cache-Control: no-store`.

- `POST /api/auth/login` — Login dengan `nomorKaryawan` & `password`.
- `GET /api/auth/me` — Profil user aktif, divisi, dan izin (`allowGalleryUpload`, `allowLocationTracking`).
- `GET /api/divisions` | `POST /api/divisions` | `PUT /api/divisions/[id]` | `DELETE /api/divisions/[id]` — CRUD Divisi Pegawai.
- `GET /api/machines` | `POST /api/machines` | `PUT /api/machines/[id]` | `DELETE /api/machines/[id]` — CRUD Mesin Dipilih.
- `GET /api/users` | `POST /api/users` | `PUT /api/users/[id]` | `DELETE /api/users/[id]` — Manajemen Karyawan & izin galeri/lokasi.
- `POST /api/users/import-preview` & `POST /api/users/import-confirm` — Parse file Excel & simpan hanya karyawan yang dipilih.
- `GET /api/reports` | `POST /api/reports` | `PUT /api/reports/[id]` — Buat & ambil laporan kerja (termasuk foto `before`/`after`, `startTime`, `finishTime`, `durationSeconds`, dan lokasi).
- `POST /api/location` & `GET /api/location/tracking` — Kirim posisi real-time mekanik & ambil posisi terbaru karyawan untuk Maps.
- `GET /api/analytics/performance` — Data grafik performa karyawan.
- `GET /api/recaps` — Data rekapan mingguan, bulanan, tahunan, dan per karyawan.
- `GET /api/exports/excel` & `GET /api/exports/pdf` — Export data ke Excel dan PDF.

## 7. Environment Variables
- `/backend/.env.example`:
  ```env
  DATABASE_URL="mysql://root:@127.0.0.1:3306/tsw_database_mekanik"
  JWT_SECRET="ganti-dengan-secret-key-yang-panjang-dan-acak"