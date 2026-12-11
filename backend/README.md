# TSW MECHANIC APP — Backend

REST API Next.js App Router untuk aplikasi operasional mekanik
PT THREE SIX WORLD.

**Status:** Tahap 0–11 selesai. TypeScript strict, Drizzle ORM, MySQL/MariaDB.

Dokumen terkait:

- [`../PRD.md`](../PRD.md)
- [`../README.md`](../README.md) — ikhtisar proyek & panduan migrasi produksi
- [`../mobile/README.md`](../mobile/README.md)

---

## 1. Teknologi

- Next.js 16.5.1 (App Router, route handlers)
- TypeScript strict
- Drizzle ORM + `mysql2/promise` (connection pool di-cache)
- Zod untuk validasi
- JWT HS256 (`jose`), bcrypt (`bcryptjs`)
- ExcelJS (import/export Excel), jsPDF + jspdf-autotable (PDF)
- MySQL/MariaDB `utf8mb4`

---

## 2. Prasyarat

- Node.js LTS (pengembangan saat ini Node 24.19.0) dan npm.
- XAMPP MySQL/MariaDB aktif di `127.0.0.1:3306`.
- Database `tsw_database_mekanik`.

---

## 3. Menjalankan di XAMPP Lokal

### 3.1 Buat database

```sql
CREATE DATABASE IF NOT EXISTS tsw_database_mekanik
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

### 3.2 Environment

```bash
cd backend
copy .env.example .env.local
```

Isi `.env.local`:

```env
DATABASE_URL="mysql://root:@127.0.0.1:3306/tsw_database_mekanik"
JWT_SECRET="ganti-dengan-secret-key-yang-panjang-dan-acak"
UPLOAD_DIR="storage/uploads"
FILE_BASE_URL=""
```

`JWT_SECRET` minimal 32 karakter.

### 3.3 Migrasi, seed, jalankan

```bash
npm install
npm run db:migrate
npm run db:seed       # opsional, data demo
npm run dev           # development
# atau production lokal:
npm run build
npm start
```

Seed bersifat idempotent:

- 3 divisi, 4 akun, 6 mesin.
- 38 laporan contoh (36 selesai, 1 in_progress, 1 draft) hanya bila
  `work_reports` masih kosong.
- Data yang sudah diubah admin tidak ditimpa.

Akun demo: lihat [`../README.md#4-kredensial-uji-lokal`](../README.md#4-kredensial-uji-lokal).

---

## 4. Environment Variables

| Variable | Wajib | Contoh | Keterangan |
| -------- | ----- | ------ | ---------- |
| `DATABASE_URL` | Ya | `mysql://root:@127.0.0.1:3306/tsw_database_mekanik` | URL MySQL; encode karakter khusus password |
| `JWT_SECRET` | Ya | string acak ≥32 karakter | Kunci tanda tangan JWT |
| `UPLOAD_DIR` | Ya (default ada) | `storage/uploads` | Folder foto; relatif terhadap `backend` atau absolut |
| `FILE_BASE_URL` | Produksi | `https://api.domain-anda.com` | Origin publik untuk URL foto; kosong = dari request |

`dotenv` memuat `.env.local` lalu `.env`. Next.js juga memuat `.env.local` pada
runtime. Jangan commit file environment.

---

## 5. Script npm

| Script | Fungsi |
| ------ | ------ |
| `npm run dev` | Next.js development |
| `npm run build` | Build produksi |
| `npm start` | Jalankan hasil build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:generate` | Generate migrasi dari schema |
| `npm run db:migrate` | Terapkan migrasi |
| `npm run db:push` | Push schema langsung (hindari di produksi) |
| `npm run db:seed` | Seed data demo idempotent |
| `npm run db:studio` | Drizzle Studio |

---

## 6. Skema Database

### `divisions`

- `id`, `nama_divisi` (unik), `keterangan`, `created_at`.

### `users`

- `id`, `nomor_karyawan` (unik), `nama`, `password_hash`.
- `role` (`admin`/`mekanik`), `is_active`.
- `division_id` (FK, nullable), `allow_gallery_upload`,
  `allow_location_tracking`.
- `last_latitude`, `last_longitude`, `last_location_at`.
- `created_at`.

### `machines`

- `id`, `kode_mesin` (unik), `nama_mesin`, `division_id` (FK).
- `merk_tipe`, `status` (`normal`/`rusak`/`maintenance`), `updated_at`.

### `work_reports`

- `id`, `user_id` (FK), `nomor_karyawan`, `division_id`, `machine_id`.
- `nama_pelapor`, `kerusakan`, `keterangan_tambahan`.
- `start_time`, `finish_time`, `duration_seconds`.
- `photo_before_url`, `photo_after_url`, `photo_source`.
- `latitude`, `longitude`, `status` (`draft`/`in_progress`/`selesai`).
- `created_at`.
- Index: user+created, created, division, machine.

---

## 7. Konvensi API

### Response sukses

```json
{ "data": { } }
```

### Response error

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Data yang dikirim tidak valid.",
    "details": [{ "field": "nama", "message": "Nama wajib diisi." }]
  }
}
```

Status yang dipakai: `400`, `401`, `403`, `404`, `409`, `500`.

Semua response API menyertakan:

- `Access-Control-Allow-Origin: *`
- `Cache-Control: no-store`
- `OPTIONS` preflight `204`.

### Autentikasi

- Login menghasilkan JWT HS256, berlaku 7 hari.
- Issuer: `tsw-mechanic-backend`; audience: `tsw-mechanic-mobile`.
- Setiap request terautentikasi memakai `Authorization: Bearer <token>`.
- Role dan izin dibaca ulang dari database, bukan hanya dari klaim token.
- Akun nonaktif ditolak `403 ACCOUNT_INACTIVE`.

---

## 8. Endpoint

| Method | Path | Akses |
| ------ | ---- | ----- |
| POST | `/api/auth/login` | publik |
| GET | `/api/auth/me` | semua user aktif |
| GET/POST | `/api/divisions` | GET semua; POST admin |
| PUT/DELETE | `/api/divisions/[id]` | admin |
| GET/POST | `/api/machines` | GET semua; POST admin |
| PUT/DELETE | `/api/machines/[id]` | admin |
| GET/POST | `/api/users` | admin |
| PUT/DELETE | `/api/users/[id]` | admin |
| POST | `/api/users/import-preview` | admin |
| POST | `/api/users/import-confirm` | admin |
| GET/POST | `/api/reports` | semua; mekanik hanya laporan sendiri |
| PUT | `/api/reports/[id]` | admin/pemilik |
| GET | `/api/files/[...path]` | admin/pemilik file |
| POST | `/api/location` | user dengan izin lokasi |
| GET | `/api/location/tracking` | admin |
| GET | `/api/analytics/performance` | admin |
| GET | `/api/recaps` | admin |
| GET | `/api/exports/excel` | admin |
| GET | `/api/exports/pdf` | admin |

### 8.1 Login

```json
POST /api/auth/login
{ "nomorKaryawan": "ADM001", "password": "Admin123!" }
```

Response:

```json
{
  "data": {
    "token": "<jwt>",
    "user": {
      "id": 1,
      "nomorKaryawan": "ADM001",
      "nama": "Admin Mekanik",
      "role": "admin",
      "isActive": true,
      "divisionId": null,
      "division": null,
      "allowGalleryUpload": true,
      "allowLocationTracking": true
    }
  }
}
```

### 8.2 Karyawan

`GET /api/users` mengembalikan seluruh user (tanpa hash password), diurutkan
berdasarkan nomor karyawan. Tidak ada pagination; jumlah user operasional
diasumsikan terbatas.

`POST /api/users` menerima:

```json
{
  "nomorKaryawan": "MKN004",
  "nama": "Nama Karyawan",
  "password": "minimal6",
  "role": "mekanik",
  "divisionId": 2,
  "allowGalleryUpload": false,
  "allowLocationTracking": true,
  "isActive": true
}
```

`PUT /api/users/[id]` menerima sebagian field di atas (termasuk `password` untuk
reset password). `DELETE` mengembalikan `204`; jika user punya laporan,
dikembalikan `409 USER_IN_USE`.

### 8.3 Import Excel

Preview:

```http
POST /api/users/import-preview
Content-Type: multipart/form-data
field: file (.xlsx, maksimal 10 MB)
```

Response berisi `fileName`, `sheetName`, `headerRow`, `totalRows`,
`validCount`, `invalidCount`, `duplicateCount`, dan `rows`:

```json
{
  "rowNumber": 2,
  "nomorKaryawan": "MKN010",
  "nama": "Nama",
  "divisi": "Maintenance",
  "divisionId": 2,
  "role": "mekanik",
  "useDefaultPassword": true,
  "status": "valid",
  "errors": []
}
```

Status baris: `valid`, `duplicate`, `invalid`.

Kolom yang didukung (header boleh berada di baris 1–10):

```text
nomor_karyawan | nama | divisi | role (opsional) | password (opsional)
```

- Password kosong memakai nomor karyawan.
- Divisi harus sudah terdaftar; jika tidak, baris `invalid`.
- Nomor duplikat di file atau database menjadi `duplicate`.
- Konfirmasi:

```http
POST /api/users/import-confirm
multipart: file, rowNumbers (JSON array, mis. [2,3])
```

Hanya baris valid yang boleh dipilih. Import atomik; error validasi `400`,
duplikat `409`.

### 8.4 Laporan kerja

`POST /api/reports` memakai `multipart/form-data`:

| Field | Wajib | Keterangan |
| ----- | ----- | ---------- |
| `machineId` | ya | ID mesin |
| `kerusakan` | ya | Maks 5000 karakter |
| `namaPelapor` | ya | Maks 100 karakter |
| `keteranganTambahan` | tidak | Maks 5000 karakter |
| `startTime` | untuk `selesai` | ISO 8601 |
| `finishTime` | untuk `selesai` | ISO 8601, tidak sebelum start |
| `status` | tidak | `in_progress`/`selesai`; default `selesai` |
| `latitude`, `longitude` | tidak | Koordinat valid |
| `photoBefore`, `photoAfter` | untuk `selesai` | JPEG/PNG/WebP, maks 10 MB/file |
| `photoBeforeSource`, `photoAfterSource` | tidak | `camera`/`gallery`; galeri dicek izin |
| `durationSeconds` | tidak dikirim | Dihitung server dari start/finish |

`GET /api/reports` mengembalikan semua laporan untuk admin, atau hanya laporan
milik mekanik. Data diurutkan terbaru. Belum ada pagination.

`PUT /api/reports/[id]` menerima perubahan parsial dengan aturan yang sama.
Laporan yang sudah `selesai` harus tetap memiliki foto dan waktu.

Foto disajikan oleh `GET /api/files/reports/<userId>/<tahun>/<bulan>/<file>` dan
memerlukan Bearer token; mekanik hanya boleh membuka file miliknya.

### 8.5 Lokasi

```http
POST /api/location
{ "latitude": -6.2, "longitude": 106.816666 }
```

Hanya untuk user dengan `allowLocationTracking = true`; server mengisi
`last_location_at` dengan jam server.

`GET /api/location/tracking` (admin) mengembalikan user yang memiliki
`last_location_at`, diurutkan terbaru.

### 8.6 Analytics, rekapan, export

Query bersama:

```text
period=weekly|monthly|yearly|employee
date=YYYY-MM-DD                  # weekly/monthly/yearly, default hari ini WIB
userId, divisionId, machineId    # filter opsional
period=employee: userId, from, to (tanggal WIB, inklusif)
```

Aturan:

- Periode didasarkan pada `work_reports.created_at`.
- Minggu dimulai Senin 00:00 WIB.
- Bulan/tahun memakai batas kalender WIB.
- Rata-rata durasi dihitung dari laporan selesai yang memiliki durasi efektif.
- Mode employee mengembalikan `reports` detail.

Endpoint:

- `GET /api/analytics/performance` — `summary`, `employees` (hanya yang punya
  minimal satu pekerjaan selesai).
- `GET /api/recaps` — `summary`, `employees`, dan `reports` pada mode employee.
- `GET /api/exports/excel` — workbook sheet `Rekap` + `Detail`.
- `GET /api/exports/pdf` — ringkasan + tabel; detail untuk mode employee.

Export mengembalikan `Content-Disposition: attachment` dan memerlukan token
admin.

---

## 9. Penyimpanan Foto

- Root: `UPLOAD_DIR` (`storage/uploads` default).
- Struktur: `reports/<userId>/<tahun>/<bulan>/<report-key>-<side>-<source>.<ext>`.
- Format dideteksi dari isi file: JPEG/PNG/WebP.
- Maksimum 10 MB per foto.
- Nama file menyimpan sumber (`camera`/`gallery`) agar penggantian satu foto
  tidak kehilangan informasi sumber pasangannya.
- File hanya diakses lewat route API ber-JWT.
- Di produksi, gunakan volume persisten dan backup terpisah dari database.

---

## 10. Verifikasi

```bash
npm run typecheck
npm run build
```

Uji manual cepat:

```bash
curl -X POST http://127.0.0.1:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d "{\"nomorKaryawan\":\"ADM001\",\"password\":\"Admin123!\"}"
```

Gunakan token untuk `GET /api/auth/me`, `GET /api/recaps`, dan export.

---

## 11. Migrasi ke Server Online

Panduan lengkap ada di [`../README.md#8-panduan-migrasi-xampp-lokal--server-onlineproduksi`](../README.md#8-panduan-migrasi-xampp-lokal--server-onlineproduksi).
Ringkasan backend:

1. Dump database lokal dan backup `storage/uploads`.
2. Buat database/user MySQL online (least privilege).
3. Import dump, lalu `npm ci && npm run db:migrate`.
4. Buat `.env.local` produksi: `DATABASE_URL`, `JWT_SECRET` baru,
   `UPLOAD_DIR` absolut/persisten, `FILE_BASE_URL` HTTPS.
5. Salin uploads, atur ownership/permission.
6. `npm run build`, jalankan `npm start` via systemd/PM2.
7. Pasang Nginx + TLS; `client_max_body_size` minimal 25 MB.
8. Jangan jalankan seed demo di produksi; bootstrap admin dengan hash bcrypt.
9. Verifikasi login, laporan+foto, tracking, rekapan, dan export.
10. Backup rutin database + uploads; simpan rollback build/dump.

### Zona waktu produksi

Disarankan server Node dan MySQL memakai UTC, sementara aplikasi tetap
menghitung/menampilkan WIB. Setelah migrasi, uji laporan di sekitar pergantian
hari WIB (23:59:59 dan 00:00:00) untuk memastikan batas minggu/bulan/tahun.

---

## 12. Catatan Audit Dependensi

`npm audit --omit=dev` melaporkan 8 temuan transitif (6 moderate, 2 high) dari
`exceljs` → `unzipper`/`glob`/`uuid`. Perbaikan otomatis menurunkan ExcelJS ke
1.7.0 (breaking change), jadi belum diterapkan. Mitigasi saat ini:

- import Excel hanya untuk admin,
- file dibatasi `.xlsx` maksimal 10 MB,
- validasi header/ukuran sebelum parsing,
- pantau rilis ExcelJS dan lakukan upgrade teruji saat tersedia.

Jangan menjalankan `npm audit fix --force` tanpa menguji ulang import/export.

## 13. Troubleshooting

- **`ECONNREFUSED 127.0.0.1:3306`** — MySQL XAMPP belum berjalan atau port
  berbeda.
- **`ER_ACCESS_DENIED_ERROR`** — cek user/password `DATABASE_URL`; encode
  karakter khusus.
- **`JWT_SECRET minimal 32 karakter`** — isi secret yang cukup panjang.
- **Foto 404/403** — cek `UPLOAD_DIR`, permission, dan kepemilikan laporan.
- **URL foto memakai localhost dari ponsel** — isi `FILE_BASE_URL` dengan origin
  LAN/HTTPS yang dapat diakses perangkat.
- **413 Request Entity Too Large** — naikkan `client_max_body_size` di reverse
  proxy.
- **Import gagal header** — gunakan kolom `nomor_karyawan`, `nama`, `divisi`;
  header boleh di baris 1–10.
- **Rekapan kosong** — pastikan laporan berada pada periode `created_at` dan
  filter user/divisi/mesin cocok.
- **Export lambat** — batasi rentang/filter; data besar memerlukan waktu dan
  memori lebih banyak.
