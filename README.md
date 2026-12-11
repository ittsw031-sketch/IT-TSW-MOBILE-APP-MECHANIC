# TSW MECHANIC APP

Aplikasi operasional mekanik **PT THREE SIX WORLD** untuk mencatat pekerjaan
secara real-time, mengelola master data, memantau lokasi, dan membuat rekapan
serta export Excel/PDF.

**Status:** Tahap 0–11 selesai. Proyek terdiri dari backend Next.js dan aplikasi
mobile React Native + Expo Router.

Dokumen terkait:

- [`PRD.md`](./PRD.md) — kebutuhan produk dan skema data.
- [`AGENTS.md`](./AGENTS.md) — aturan kerja proyek.
- [`backend/README.md`](./backend/README.md) — panduan backend & kontrak API.
- [`mobile/README.md`](./mobile/README.md) — panduan aplikasi mobile.

---

## 1. Arsitektur

```text
Aplikasi Mobile (Expo / React Native)
        │  HTTPS + JWT Bearer
        ▼
Backend Next.js App Router (REST API)
        │  Drizzle ORM + mysql2
        ▼
MySQL / MariaDB  ──  storage/uploads (foto laporan)
```

- **Backend:** Next.js 16 App Router, TypeScript strict, Drizzle ORM,
  `mysql2/promise`, Zod, JWT (`jose`), bcrypt, ExcelJS, jsPDF.
- **Database:** `tsw_database_mekanik` (MySQL/MariaDB, `utf8mb4_unicode_ci`).
- **Mobile:** Expo SDK 58, Expo Router, TypeScript strict, `expo-secure-store`,
  AsyncStorage, kamera/galeri, lokasi, peta, date picker, sharing.
- **Zona waktu:** data waktu disimpan UTC; periode dan tampilan rekapan
  menggunakan **Asia/Jakarta (WIB)**. Minggu dimulai Senin.
- **Autentikasi:** JWT HS256 berlaku 7 hari; role dan izin selalu dibaca ulang
  dari database pada setiap request.
- **Foto:** disimpan di `backend/storage/uploads` dan hanya dapat diakses lewat
  endpoint terautentikasi `GET /api/files/[...path]`.

### Struktur folder

```text
.
├── AGENTS.md
├── PRD.md
├── README.md
├── backend/
│   ├── drizzle/                 # migrasi SQL
│   ├── src/app/api/             # route handler REST
│   ├── src/db/                  # schema, pool, seed
│   ├── src/lib/                 # auth, JWT, storage, recap, export, dll.
│   ├── storage/uploads/         # penyimpanan foto (gitignored)
│   └── README.md
└── mobile/
    ├── src/app/                 # route Expo Router
    ├── src/api/                 # client fetch + endpoint
    ├── src/auth/                # AuthContext + secure store
    ├── src/components/          # UI, admin, laporan
    ├── src/lib/                 # WIB, draft, helper query
    ├── src/theme/               # token desain
    └── README.md
```

---

## 2. Prasyarat

- Node.js LTS (lingkungan pengembangan saat ini: Node 24.19.0) dan npm 11+.
- XAMPP dengan MySQL/MariaDB aktif pada `127.0.0.1:3306`.
- Expo Go SDK 58 di perangkat Android/iOS, atau emulator Android/iOS.
- Untuk produksi: server Linux, MySQL 8/MariaDB, domain, HTTPS, dan reverse
  proxy (contoh Nginx).

---

## 3. Menjalankan di XAMPP Lokal

### 3.1 Siapkan database

Buka phpMyAdmin atau jalankan:

```sql
CREATE DATABASE IF NOT EXISTS tsw_database_mekanik
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

### 3.2 Backend

```bash
cd backend
copy .env.example .env.local
```

Isi `backend/.env.local`:

```env
DATABASE_URL="mysql://root:@127.0.0.1:3306/tsw_database_mekanik"
JWT_SECRET="ganti-dengan-random-string-minimal-32-karakter"
UPLOAD_DIR="storage/uploads"
FILE_BASE_URL=""
```

Jalankan:

```bash
npm install
npm run db:migrate
npm run db:seed        # opsional: data demo (idempotent)
npm run dev            # atau: npm run build && npm start
```

Backend tersedia di `http://localhost:3000` dan `http://<IP-LAN>:3000`.
Pastikan Windows Firewall mengizinkan port `3000` bila memakai perangkat fisik.

> `db:seed` membuat data demo: 3 divisi, 4 akun, 6 mesin, dan 38 laporan contoh.
> Seed hanya membuat laporan contoh bila tabel `work_reports` masih kosong.

### 3.3 Mobile

```bash
cd mobile
copy .env.example .env
```

Sesuaikan `EXPO_PUBLIC_API_URL`:

- Perangkat fisik (Expo Go): `http://<IP-LAN-komputer>:3000`
- Emulator Android: `http://10.0.2.2:3000`
- iOS Simulator: `http://127.0.0.1:3000`

Jalankan:

```bash
npm install
npm start
```

Pindai QR dengan Expo Go, atau tekan `a`/`i` untuk emulator.

---

## 4. Kredensial Uji (Lokal)

| Nomor Karyawan | Password      | Role    | Divisi      | Galeri | Lokasi |
| -------------- | ------------- | ------- | ----------- | ------ | ------ |
| `ADM001`       | `Admin123!`   | admin   | -           | Ya     | Ya     |
| `MKN001`       | `Mekanik123!` | mekanik | Maintenance | Tidak  | Ya     |
| `MKN002`       | `Mekanik123!` | mekanik | Produksi    | Ya     | Ya     |
| `MKN003`       | `Mekanik123!` | mekanik | Utility     | Tidak  | Tidak  |

> **Wajib diganti sebelum produksi.** Jangan memakai kredensial demo pada server
> online.

---

## 5. Ringkasan Fitur

### Mekanik

- Login, identitas karyawan, divisi, izin galeri/lokasi, jam WIB real-time.
- Laporan kerja: pilih mesin, kerusakan, nama pelapor, keterangan tambahan.
- Timer Start/Finish real-time; durasi dihitung ulang oleh server.
- Foto Before/After dari kamera; galeri hanya bila diizinkan Admin.
- Draft lokal (form, timer, foto) yang dipulihkan setelah aplikasi ditutup.
- Lokasi disertakan saat mengirim laporan; posisi terakhir juga dikirim ke
  endpoint tracking jika diizinkan.
- Riwayat laporan dan detail termasuk foto ber-token.

### Admin

- Kelola karyawan: tambah/edit, role, divisi, status aktif, izin galeri/lokasi,
  reset password, hapus dengan penanganan `409`.
- Import Excel selektif: preview valid/duplikat/error, pilih baris, konfirmasi.
- CRUD divisi dan mesin lengkap.
- Tracking lokasi pada peta + daftar posisi terakhir dan waktu WIB.
- Grafik performa karyawan (pekerjaan selesai & rata-rata durasi).
- Rekapan mingguan/bulanan/tahunan/per karyawan dengan filter WIB.
- Export dan bagikan Excel (`.xlsx`) / PDF (`.pdf`).

---

## 6. Ringkasan Endpoint

Semua endpoint selain login memerlukan:

```http
Authorization: Bearer <JWT>
```

Response sukses: `{ "data": ... }`. Response error:
`{ "error": { "code": "...", "message": "...", "details"?: ... } }`.

| Method | Endpoint | Akses | Keterangan |
| ------ | -------- | ----- | ---------- |
| POST | `/api/auth/login` | publik | Login nomor karyawan + password |
| GET | `/api/auth/me` | semua | Profil, divisi, izin |
| GET/POST | `/api/divisions` | GET semua, POST admin | Divisi |
| PUT/DELETE | `/api/divisions/[id]` | admin | Ubah/hapus divisi |
| GET/POST | `/api/machines` | GET semua, POST admin | Mesin |
| PUT/DELETE | `/api/machines/[id]` | admin | Ubah/hapus mesin |
| GET/POST | `/api/users` | admin | Daftar/tambah karyawan |
| PUT/DELETE | `/api/users/[id]` | admin | Ubah/hapus karyawan |
| POST | `/api/users/import-preview` | admin | Preview Excel |
| POST | `/api/users/import-confirm` | admin | Import baris terpilih |
| GET/POST | `/api/reports` | semua | Riwayat/tambah laporan |
| PUT | `/api/reports/[id]` | admin/pemilik | Ubah laporan |
| GET | `/api/files/[...path]` | pemilik/admin | Foto laporan ber-token |
| POST | `/api/location` | mekanik dengan izin | Update posisi terakhir |
| GET | `/api/location/tracking` | admin | Posisi terakhir semua karyawan |
| GET | `/api/analytics/performance` | admin | Data grafik performa |
| GET | `/api/recaps` | admin | Rekapan periode |
| GET | `/api/exports/excel` | admin | Export `.xlsx` |
| GET | `/api/exports/pdf` | admin | Export `.pdf` |

Detail kontrak request/response dan batasan ada di
[`backend/README.md`](./backend/README.md).

---

## 7. Verifikasi

Dari root workspace:

```bash
# Backend
cd backend
npm run typecheck
npm run build

# Mobile
cd ../mobile
npx tsc --noEmit
npx expo lint
npx expo-doctor
npx expo install --check
npx expo export --platform android
```

Status verifikasi terakhir:

- Backend typecheck dan production build: lulus.
- Mobile `tsc --noEmit`, `expo lint`, `expo-doctor` (20/20), dan
  `expo install --check`: lulus.
- Export Android: berhasil.
- Uji kontrak API, rekapan WIB, tracking, import Excel, dan export Excel/PDF:
  lulus (lihat laporan tahap terkait).

---

## 8. Panduan Migrasi XAMPP Lokal → Server Online/Produksi

> Lakukan pada jadwal maintenance. Siapkan rollback sebelum cutover.

### 8.1 Backup lokal

```powershell
C:\xampp\mysql\bin\mysqldump.exe -u root ^
  --databases tsw_database_mekanik ^
  --routines --triggers --single-transaction --default-character-set=utf8mb4 ^
  > tsw_database_mekanik.sql
```

Backup juga:

- Folder `backend/storage/uploads` (foto laporan).
- File `backend/.env.local` (simpan di tempat aman, jangan commit).
- Konfigurasi mobile/backend yang dipakai saat ini.

### 8.2 Siapkan server produksi

Pasang:

- Node.js LTS, npm.
- MySQL 8 / MariaDB yang kompatibel.
- Nginx (atau reverse proxy lain) + sertifikat TLS (mis. Let's Encrypt).
- Direktori aplikasi, mis. `/var/www/tsw-mechanic`, dan user sistem non-root.

Set zona waktu server secara konsisten, disarankan UTC:

```bash
sudo timedatectl set-timezone UTC
```

Pada MySQL, gunakan `default-time-zone='+00:00'` (atau pastikan sesi database
konsisten). Aplikasi tetap menampilkan WIB.

### 8.3 Buat database & user online

```sql
CREATE DATABASE tsw_database_mekanik
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER 'tsw_app'@'127.0.0.1' IDENTIFIED BY 'PASSWORD_KUAT';
GRANT SELECT, INSERT, UPDATE, DELETE
  ON tsw_database_mekanik.* TO 'tsw_app'@'127.0.0.1';
FLUSH PRIVILEGES;
```

Untuk menjalankan migrasi, gunakan user deploy yang memiliki hak DDL
(`CREATE`, `ALTER`, `INDEX`, `REFERENCES`, `DROP`) atau jalankan migrasi sebagai
admin database, lalu aplikasi memakai `tsw_app` dengan hak DML saja.

### 8.4 Import database

Salin dump ke server, lalu:

```bash
mysql -u root -p < tsw_database_mekanik.sql
```

Jika dump dibuat tanpa `--databases`, buat database terlebih dahulu dan import
ke database tersebut. Setelah import, jalankan migrasi terbaru:

```bash
cd /var/www/tsw-mechanic/backend
npm ci
npm run db:migrate
```

### 8.5 Konfigurasi backend produksi

Buat `backend/.env.local` di server dengan permission ketat (`600`):

```env
DATABASE_URL="mysql://tsw_app:PASSWORD_URL_ENCODED@127.0.0.1:3306/tsw_database_mekanik"
JWT_SECRET="HASIL_RANDOM_MINIMAL_32_KARAKTER"
UPLOAD_DIR="/var/lib/tsw-mechanic/uploads"
FILE_BASE_URL="https://api.domain-anda.com"
```

Buat secret JWT baru:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Aturan penting:

- Jangan memakai `JWT_SECRET` lokal.
- URL-encode karakter khusus pada password `DATABASE_URL`.
- `UPLOAD_DIR` harus persisten dan dapat ditulis user aplikasi.
- `FILE_BASE_URL` harus origin publik backend, mis. `https://api.domain-anda.com`.
- `FILE_BASE_URL` kosong hanya cocok untuk dev; di produksi isi eksplisit.

### 8.6 Pindahkan foto

Salin isi `backend/storage/uploads` lokal ke `UPLOAD_DIR` produksi, pertahankan
struktur `reports/<userId>/<tahun>/<bulan>/`. Pastikan ownership dan permission
benar. Jangan mengekspos folder upload langsung dari web server; akses foto
harus lewat endpoint API ber-JWT.

### 8.7 Build dan jalankan backend

```bash
cd /var/www/tsw-mechanic/backend
npm ci
npm run db:migrate
npm run build
NODE_ENV=production npm start
```

Gunakan process manager, misalnya systemd:

```ini
[Unit]
Description=TSW Mechanic Backend
After=network.target mysql.service

[Service]
Type=simple
User=tsw
WorkingDirectory=/var/www/tsw-mechanic/backend
Environment=NODE_ENV=production
ExecStart=/usr/bin/npm start
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Contoh reverse proxy Nginx:

```nginx
server {
    listen 443 ssl http2;
    server_name api.domain-anda.com;

    ssl_certificate     /etc/letsencrypt/live/api.domain-anda.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.domain-anda.com/privkey.pem;

    # Foto laporan dapat mencapai 10 MB per file dan dikirim dua sekaligus.
    client_max_body_size 25m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;
    }
}
```

Arahkan HTTP ke HTTPS dan batasi akses port `3000` hanya dari reverse proxy.

### 8.8 Bootstrap akun admin produksi

**Jangan menjalankan `db:seed` di produksi kecuali memang menginginkan data
demo.** Opsi yang disarankan:

1. Jalankan migrasi saja.
2. Buat hash password:

   ```bash
   node -e "console.log(require('bcryptjs').hashSync(process.argv[1], 10))" 'PasswordAdminKuat!'
   ```

3. Insert admin awal:

   ```sql
   INSERT INTO users
     (nomor_karyawan, nama, password_hash, role, is_active,
      division_id, allow_gallery_upload, allow_location_tracking)
   VALUES
     ('ADM001', 'Admin Mekanik', '<HASH_BCRYPT>', 'admin', 1,
      NULL, 1, 1);
   ```

4. Login, buat divisi/mesin/karyawan nyata melalui aplikasi.

Jika tetap memakai seed demo, segera ganti semua password, hapus laporan contoh,
dan hapus akun/mesin/divisi demo sebelum menerima data produksi.

### 8.9 Build aplikasi mobile produksi

Ubah `mobile/.env` (atau environment build):

```env
EXPO_PUBLIC_API_URL=https://api.domain-anda.com
```

Catatan:

- `EXPO_PUBLIC_*` di-inline saat build; **rebuild aplikasi** setelah mengganti
  URL.
- Tambahkan `android.package` dan `ios.bundleIdentifier` di `app.json` sebelum
  build toko.
- Untuk `react-native-maps` di build standalone, daftarkan Google Maps API key
  melalui config plugin `react-native-maps` (Expo Go memakai konfigurasi
  bawaan).
- Gunakan HTTPS di produksi. HTTP cleartext hanya untuk LAN/Expo Go.
- Build dengan EAS (contoh):

  ```bash
  cd mobile
  npx eas-cli@latest build:configure
  npx eas-cli@latest build --platform android --profile production
  npx eas-cli@latest build --platform ios --profile production
  ```

- Uji ulang izin kamera, galeri, lokasi, peta, dan share sheet pada build rilis.

### 8.10 Cutover & verifikasi

1. Hentikan penulisan data lama (maintenance).
2. Backup ulang DB + uploads lokal.
3. Import DB dan salin uploads.
4. Jalankan migrasi, build, start backend.
5. Uji login admin/mekanik, laporan, foto, tracking, rekapan, dan export.
6. Pastikan file foto lama dapat dibuka dengan token.
7. Build/install mobile dengan URL produksi.
8. Pantau log, error 500/401, kapasitas disk, dan performa export.
9. Simpan dump, build lama, dan konfigurasi lama untuk rollback.

### 8.11 Checklist keamanan & operasional

- Ganti seluruh password demo dan `JWT_SECRET`.
- Gunakan user database dengan least privilege; jangan pakai `root`.
- Aktifkan HTTPS dan firewall; batasi port database dari publik.
- Backup harian database + `UPLOAD_DIR`; uji restore.
- Jangan commit `.env`, foto upload, atau kunci privat.
- Monitor ukuran upload dan kuota disk.
- `CORS` saat ini `*` karena autentikasi memakai Bearer (bukan cookie). Jika
  nanti memakai cookie, batasi origin secara eksplisit.
- Rate limiting belum diterapkan di aplikasi; pertimbangkan di reverse proxy.
- Rotasi password/JWT dan audit akun secara berkala.

---

## 9. Batasan & Hal yang Perlu Diuji di Perangkat Fisik

- Login/logout, persistensi sesi SecureStore, token kedaluwarsa, akun nonaktif.
- Kamera/galeri (izin ditolak/diizinkan), konversi HEIC, ukuran foto, upload
  lambat.
- Izin lokasi: izin sekali, izin ditolak, layanan lokasi mati, koordinat tidak
  tersedia; peta dan marker pada Android/iOS.
- Draft lokal setelah aplikasi di-force close, restart perangkat, dan update
  aplikasi (path dokumen iOS).
- Timer saat aplikasi background/foreground.
- Form panjang, keyboard, layar kecil, tablet, mode gelap sistem, aksesibilitas.
- Share sheet dan file Excel/PDF pada aplikasi pembaca nyata.
- Google Maps API key pada build standalone.
- Koneksi HTTPS, proxy, CORS, dan konfigurasi server produksi.
- Beban besar: ribuan laporan, export besar, banyak marker.

---

## 10. Catatan Audit Akhir

- `npm audit` backend: **8 temuan (6 moderate, 2 high)** yang seluruhnya berasal
  dari dependensi transitif `exceljs` (`unzipper`, `glob`, `uuid`). Perbaikan
  otomatis akan menurunkan `exceljs` ke 1.7.0 (breaking change) sehingga tidak
  diterapkan. Endpoint import bersifat admin-only dan dibatasi 10 MB; tetap
  pantau rilis perbaikan ExcelJS.
- `npm audit` mobile: **3 moderate** dari rantai tooling Expo
  (`@expo/fingerprint` → `minimatch`). `npm audit fix --force` akan menurunkan
  Expo ke SDK 52 dan merusak proyek, sehingga tidak diterapkan.
- Tidak ada secret JWT/API key yang ditemukan di source, dokumentasi, atau build.
- `.env`/`.env.local` diabaikan oleh `.gitignore` root, backend, dan mobile;
  `.env.example` hanya berisi placeholder.
- Folder upload hanya berisi `.gitkeep`; tidak ada foto uji tertinggal.
- Skrip uji sementara dan artefak build lokal sudah dihapus/diabaikan.
- Repo Git kosong bawaan template mobile (`mobile/.git`) dihapus; `.gitignore`
  root ditambahkan agar proyek siap dijadikan satu repositori.
