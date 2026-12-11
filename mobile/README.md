# TSW MECHANIC APP — Mobile

Aplikasi mobile React Native + Expo Router untuk mekanik dan admin
PT THREE SIX WORLD.

**Status:** Tahap 0–11 selesai. Expo SDK 58, TypeScript strict.

Dokumen terkait:

- [`../PRD.md`](../PRD.md)
- [`../README.md`](../README.md) — ikhtisar dan panduan migrasi produksi
- [`../backend/README.md`](../backend/README.md) — kontrak API

---

## 1. Prasyarat

- Node.js LTS dan npm.
- Backend TSW berjalan (lihat `../backend/README.md`).
- Expo Go SDK 58 di perangkat fisik, atau emulator Android/iOS.
- Ponsel dan komputer berada di jaringan yang sama untuk pengujian LAN.

---

## 2. Konfigurasi Environment

Salin `.env.example` menjadi `.env`:

```bash
cd mobile
copy .env.example .env
```

| Variable | Wajib | Contoh |
| -------- | ----- | ------ |
| `EXPO_PUBLIC_API_URL` | Ya | `http://192.168.1.10:3000` |

Pilihan URL:

- Perangkat fisik (Expo Go): `http://<IP-LAN-komputer>:3000`
- Emulator Android: `http://10.0.2.2:3000`
- iOS Simulator: `http://127.0.0.1:3000`
- Produksi: `https://api.domain-anda.com`

Nilai `EXPO_PUBLIC_*` di-inline saat build. Setelah mengubahnya, restart
development server atau rebuild aplikasi.

---

## 3. Menjalankan

Backend:

```bash
cd backend
npm run dev
```

Mobile:

```bash
cd mobile
npm install
npm start
```

Pindai QR dengan Expo Go, atau tekan `a`/`i` untuk emulator. Pastikan Windows
Firewall mengizinkan port `3000`.

---

## 4. Perintah Pemeriksaan

```bash
npm run typecheck
npm run lint
npm run doctor
npx expo install --check
npx expo export --platform android
```

---

## 5. Akun Uji (Lokal)

| Nomor Karyawan | Password      | Role    | Divisi      | Galeri | Lokasi |
| -------------- | ------------- | ------- | ----------- | ------ | ------ |
| `ADM001`       | `Admin123!`   | admin   | -           | Ya     | Ya     |
| `MKN001`       | `Mekanik123!` | mekanik | Maintenance | Tidak  | Ya     |
| `MKN002`       | `Mekanik123!` | mekanik | Produksi    | Ya     | Ya     |
| `MKN003`       | `Mekanik123!` | mekanik | Utility     | Tidak  | Tidak  |

> Ganti seluruh kredensial demo sebelum produksi.

---

## 6. Fitur

### 6.1 Login & sesi

- Login Nomor Karyawan + Password.
- Token JWT disimpan di `expo-secure-store` (fallback `localStorage` untuk web
  pengembangan).
- Profil diverifikasi ulang ke `/api/auth/me` saat aplikasi dibuka.
- Routing berdasarkan role dengan `Stack.Protected`.

### 6.2 Mekanik

- Identitas karyawan, divisi, izin galeri/lokasi, jam WIB real-time.
- Laporan kerja: mesin, kerusakan, nama pelapor, keterangan tambahan.
- Timer Start/Finish real-time; server menghitung ulang durasi.
- Foto Before/After dari kamera; galeri hanya jika `allowGalleryUpload`.
- Foto dinormalisasi ke JPEG (maks. 1600 px) agar sesuai validasi backend.
- Draft lokal: form, timer, dan salinan foto disimpan otomatis dan dipulihkan.
- Lokasi disertakan saat kirim bila `allowLocationTracking`; posisi terakhir
  juga diperbarui ke endpoint tracking.
- Riwayat laporan dan detail, termasuk foto ber-token yang dapat diperbesar.

### 6.3 Admin

- Kelola karyawan: tambah/edit, role, divisi, status aktif, izin galeri/lokasi,
  reset password, hapus dengan penanganan `409`.
- Import Excel selektif: preview valid/duplikat/error, checkbox per baris,
  pilih semua valid, konfirmasi atomik.
- CRUD divisi dan mesin lengkap.
- Tracking lokasi: peta marker, daftar posisi terakhir, waktu pembaruan WIB,
  fokus marker saat kartu diketuk.
- Grafik performa: bar chart pekerjaan selesai + rata-rata durasi.
- Rekapan mingguan/bulanan/tahunan/per karyawan dengan filter WIB.
- Export dan bagikan Excel (`.xlsx`) / PDF (`.pdf`) memakai Bearer token.

---

## 7. Panduan Uji Manual

### 7.1 Login & sesi

1. Login `ADM001` → beranda Admin.
2. Login `MKN001` → beranda Mekanik.
3. Password salah → pesan error; field kosong → validasi inline.
4. Tutup/buka aplikasi → sesi tetap selama token valid.
5. Logout → kembali ke login.

### 7.2 Laporan mekanik

1. Login `MKN001` (galeri tidak diizinkan) atau `MKN002` (galeri diizinkan).
2. Buka **Laporan Kerja**.
3. Pilih mesin, isi kerusakan/pelapor, tekan **Start**.
4. Ambil foto Before/After via kamera. Pada `MKN001` tombol Galeri nonaktif.
5. Tekan **Finish** → **Kirim Laporan**.
6. Buka detail/riwayat; foto harus tampil.
7. Uji draft: isi sebagian form, tutup aplikasi, buka kembali → data/timer/foto
   dipulihkan.

### 7.3 Admin

1. Login `ADM001`.
2. **Kelola Karyawan**: tambah/edit, ubah izin/status, reset password, lalu login
   dengan password baru. Hapus `MKN001` untuk melihat `409`.
3. **Import Excel**: file `.xlsx` dengan kolom
   `nomor_karyawan | nama | divisi | role | password`; role/password opsional,
   password kosong = nomor karyawan. Preview → centang baris valid → import.
4. **Divisi/Mesin**: tambah, edit, hapus; hapus data yang masih dipakai harus
   menghasilkan `409`.
5. **Tracking Lokasi**: kirim laporan dari mekanik dengan izin lokasi, lalu buka
   peta admin. Kartu menampilkan waktu WIB; ketuk untuk fokus marker.
6. **Grafik Performa**: ganti periode/tanggal/filter; bar chart dan rata-rata
   durasi harus konsisten dengan rekapan.
7. **Rekapan & Export**: uji mingguan, bulanan, tahunan, dan per karyawan;
   export Excel/PDF lalu bagikan lewat share sheet.

---

## 8. Struktur

- `src/app` — route Expo Router:
  - `login`, `index`, `_layout`
  - `mekanik`, `mekanik/laporan/baru`, `mekanik/riwayat`
  - `admin`, `admin/karyawan`, `admin/karyawan/import`, `admin/divisi`,
    `admin/mesin`, `admin/lokasi`, `admin/performa`, `admin/rekapan`
- `src/api` — client fetch terpusat, auth, users, divisions, machines, reports,
  location, recaps/export.
- `src/auth` — AuthContext dan storage token.
- `src/components` — UI, komponen laporan, form admin, filter rekapan.
- `src/hooks` — jam real-time dan data referensi admin.
- `src/lib` — formatter WIB, draft lokal, foto draft, query rekapan.
- `src/theme` — warna, spacing, radius, tipografi.
- `src/types` — tipe response backend.

---

## 9. Migrasi ke Produksi

### 9.1 Backend

Selesaikan migrasi backend terlebih dahulu (lihat README root/backend):
database, uploads, env, HTTPS, migrasi, build, dan admin awal.

### 9.2 Arahkan mobile ke API online

Ubah:

```env
EXPO_PUBLIC_API_URL=https://api.domain-anda.com
```

Karena nilai ini di-inline, **rebuild** aplikasi. Restart Expo saja tidak cukup
untuk build produksi.

### 9.3 Identitas aplikasi

Sebelum build toko, lengkapi `app.json`:

- `android.package`
- `ios.bundleIdentifier`
- versi aplikasi
- ikon/splash final
- izin kamera/galeri/lokasi (sudah dikonfigurasi)

Saat ini identitas paket toko belum diisi dan harus ditentukan oleh organisasi.

### 9.4 Peta pada build standalone

Expo Go memakai konfigurasi peta bawaan. Untuk build standalone Android/iOS,
daftarkan Google Maps API key melalui config plugin `react-native-maps`:

```json
[
  "react-native-maps",
  {
    "androidGoogleMapsApiKey": "GOOGLE_MAPS_ANDROID_KEY",
    "iosGoogleMapsApiKey": "GOOGLE_MAPS_IOS_KEY"
  }
]
```

Batasi API key sesuai package/bundle ID dan aktifkan Maps SDK.

### 9.5 Build EAS

```bash
npx eas-cli@latest login
npx eas-cli@latest build:configure
npx eas-cli@latest build --platform android --profile production
npx eas-cli@latest build --platform ios --profile production
```

`eas.json` belum ada di repo; `build:configure` akan membuatkannya. Simpan
secret/API key di EAS, bukan di source.

### 9.6 HTTPS & kebijakan jaringan

- Produksi wajib HTTPS.
- HTTP cleartext hanya untuk XAMPP/LAN/Expo Go.
- Pastikan perangkat dapat menjangkau domain API dan sertifikat TLS valid.
- Backend harus mengirim `FILE_BASE_URL` yang dapat diakses perangkat.

### 9.7 Setelah build

Uji ulang di build rilis:

- login/sesi
- kamera/galeri/lokasi
- peta dan marker
- draft lokal
- semua CRUD admin
- import Excel
- rekapan/performa
- export + share sheet
- file Excel/PDF terbuka di aplikasi pembaca

---

## 10. Troubleshooting

- **Tidak dapat terhubung ke server** — cek `EXPO_PUBLIC_API_URL`, IP LAN,
  firewall port 3000, dan backend berjalan.
- **Foto tidak tampil** — cek `FILE_BASE_URL` backend, token sesi, dan kepemilikan
  laporan.
- **Kamera/galeri tidak terbuka** — cek izin aplikasi di pengaturan perangkat;
  di iOS Simulator tidak ada kamera.
- **Peta kosong** — belum ada posisi tersimpan, atau API key Maps belum
  dikonfigurasi pada build standalone.
- **Lokasi tidak terkirim** — izin lokasi ditolak, layanan lokasi mati, atau
  `allowLocationTracking` dinonaktifkan Admin.
- **Import gagal** — pastikan file `.xlsx`, header benar, dan divisi sudah ada.
- **Export gagal** — cek koneksi, token, filter, dan ruang cache perangkat.
- **Perubahan `.env` tidak berlaku** — restart/rebuild; `EXPO_PUBLIC_*` dibaca
  saat build/bundle.
- **Metro cache bermasalah** — `npx expo start --clear`.

---

## 12. Catatan Audit

`npm audit --omit=dev` melaporkan 3 moderate dari rantai tooling Expo
(`@expo/fingerprint` → `minimatch`). `npm audit fix --force` akan menurunkan
Expo ke SDK 52 dan merusak proyek; jangan jalankan tanpa upgrade SDK teruji.

Tidak ada secret di source/build. File `.env` diabaikan oleh `.gitignore`.
`expo-env.d.ts`, `.expo`, `dist`, dan folder native hasil generate tidak
disimpan di repositori.

## 13. Checklist Perangkat Fisik

- Login/logout dan persistensi sesi setelah aplikasi ditutup.
- Token kedaluwarsa/akun dinonaktifkan saat sesi berjalan.
- Kamera dan galeri pada Android/iOS; tolak izin; foto HEIC.
- Upload foto besar/jaringan lambat; laporan gagal di tengah upload.
- Timer saat background/foreground dan aplikasi di-force close.
- Draft lokal setelah restart/update aplikasi.
- Izin lokasi: allow once, deny, GPS mati, lokasi tidak tersedia.
- Peta, marker, gesture, dan banyak marker.
- Keyboard/form panjang/layar kecil/tablet/rotasi.
- Semua alur admin, import, rekapan, dan export.
- Share sheet dan pembukaan file di Excel/PDF reader.
- Koneksi HTTPS produksi, sertifikat, dan domain.
