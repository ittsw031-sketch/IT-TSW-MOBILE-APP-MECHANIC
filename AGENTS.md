# AGENTS.md — Aturan Kerja TSW MECHANIC APP (PT THREE SIX WORLD)

## 1. Sumber Kebenaran Tunggal (Single Source of Truth)
- Selalu rujuk `@PRD.md` dan rencana teknis yang telah disetujui sebelum membuat, mengubah, atau menghapus kode.
- Nama database MySQL adalah `tsw_database_mekanik` (XAMPP lokal, port `3306`), dirancang agar dapat dimigrasikan ke server online tanpa mengubah alur utama aplikasi.
- Setiap perubahan kontrak API (URL endpoint, HTTP method, payload request, atau bentuk response JSON) wajib diselaraskan antara route di `/backend/src/app/api/...` dan client/tipe data di `/mobile/src/...`.

## 2. Anti-Halusinasi & Batasan Ruang Lingkup
- **Dilarang mengarang:** Jangan membuat endpoint API baru, nama tabel/kolom DB baru, nama environment variable baru, atau fungsi/library yang belum ada di proyek maupun di `@PRD.md` tanpa kesepakatan yang jelas.
- **Jangan menebak saat ambigu:** Jika ada detail yang belum jelas atau file/dependensi yang belum tersedia, periksa file terkait terlebih dahulu atau laporkan secara jelas sebelum melanjutkan.
- **Kerjakan bertahap (1 modul/tahap per giliran):** Fokus pada satu bagian per langkah (misalnya: skema DB & auth/master -> laporan kerja, timer, foto, lokasi, rekapan/export -> layar mobile). Jangan menyentuh file di luar cakupan langkah aktif kecuali benar-benar diperlukan dan dijelaskan alasannya.
- **Jaga fitur yang sudah jalan:** Jangan merombak ulang kode atau struktur yang sudah berfungsi kecuali diminta secara eksplisit.

## 3. Aturan Teknis Backend (`/backend`)
- Gunakan **Next.js App Router (TypeScript strict)**, **Drizzle ORM (`drizzle-orm/mysql2`)**, dan connection pool **`mysql2/promise`** yang di-cache agar tidak bocor koneksi saat *hot-reload* di XAMPP.
- Validasi semua input dengan `zod` dan kembalikan status HTTP serta pesan error yang jelas (`400`, `401`, `403`, `404`, `409`, `500`).
- Lindungi endpoint terautentikasi dengan verifikasi token JWT (`Authorization: Bearer <token>`) dan periksa hak akses `role` (`admin` vs `mekanik`).
- Simpan kredensial dan konfigurasi database/JWT di environment variable (`.env.local` / `.env`), bukan di-hardcode.

## 4. Aturan Teknis Mobile (`/mobile`)
- Gunakan **React Native + Expo Router (TypeScript strict)**, `StyleSheet`, dan `fetch` wrapper terpusat (`src/api/client.ts`).
- Base URL API wajib dibaca dari `process.env.EXPO_PUBLIC_API_URL` (agar mudah berpindah dari IP LAN XAMPP ke URL HTTPS server online).
- Simpan token sesi di `expo-secure-store` dan simpan **draft laporan kerja** secara lokal (mencakup `startTime`, `finishTime`, `photoBefore`, `photoAfter`, dan isian form) agar progres tidak hilang jika koneksi terputus atau aplikasi keluar sebelum tombol **Kirim** ditekan.
- **Kamera & izin galeri:** Tombol foto `Before` dan `After` wajib memicu **kamera langsung** sebagai default; akses galeri hanya boleh dibuka jika `allowGalleryUpload` bernilai aktif (`true`) sesuai pengaturan Admin.
- **Timer & durasi:** Tombol **Start** merekam waktu mulai real-time dan menjalankan timer; tombol **Finish** merekam waktu selesai dan menghentikan timer; sistem menghitung durasi (`jam`, `menit`, `detik`) secara konsisten.

## 5. Aturan Verifikasi & Pelaporan Hasil
- Jangan mengklaim suatu fitur atau langkah sudah beres tanpa memeriksa kode dan tipe TypeScript (`npx tsc --noEmit` / `npm run build` pada bagian yang relevan).
- Di akhir setiap giliran kerja, selalu sertakan:
  1. Daftar file yang dibuat atau diubah.
  2. Ringkasan perubahan utama.
  3. Cara menguji singkat serta hal yang belum diuji langsung di XAMPP atau perangkat Android/iOS.