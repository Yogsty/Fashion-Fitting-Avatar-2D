# Virtual Fashion Fitting Avatar 2D

Backend REST untuk layanan MUA. Customer mengakses katalog, membentuk avatar parametrik, melakukan fitting 2D, dan menerima rekomendasi melalui sesi anonim. Admin mengelola katalog, aset, ukuran, anchor, dan statistik. SvelteKit bertanggung jawab atas rendering dan antarmuka.

## Menjalankan backend

Prasyaratnya Node.js 22.13+, 24 atau 26 yang cocok dengan `package.json`, npm, serta MySQL 8 dengan InnoDB. Migration dan pengujian database diverifikasi pada MySQL 8.0.30 dan 8.4.13. Stack memakai Express 5, TypeScript, Prisma, Zod, Argon2id, dan Cloudinary. Pengujian memakai Vitest dan Supertest.

```powershell
cd backend
npm ci
Copy-Item .env.example .env
```

Jalankan SQL berikut melalui akun MySQL yang berwenang, lalu arahkan `DATABASE_URL` di `.env` ke database tersebut. Encode karakter khusus pada kredensial URL. Akun migration memerlukan hak DDL pada database proyek. Akun runtime dapat dibatasi pada operasi baca dan tulis data.

```sql
CREATE DATABASE IF NOT EXISTS virtual_fashion_fitting CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Isi `SEED_ADMIN_USERNAME` dan `SEED_ADMIN_PASSWORD` untuk membuat admin pertama. Password baru membutuhkan minimal 12 karakter. Aktifkan `SEED_DEMO_DATA=true` di development untuk menambah kategori, gaun draft, dan variasi ukuran. Seed yang diulang mempertahankan kredensial admin dan data demo yang sudah ada. Sebelum upload, isi ketiga variabel Cloudinary. `FRONTEND_ORIGIN` harus menunjuk tepat ke origin SvelteKit.

```powershell
npx prisma migrate deploy
npm run seed
npm run dev
```

Alamat lokalnya `http://localhost:5000`. `GET /health` mengecek Express dan koneksi MySQL. Jalankan `npm run build` dan `npm start` untuk menjalankan hasil kompilasi. Production memerlukan HTTPS dan cookie Secure. Atur `TRUST_PROXY_HOPS` sesuai jumlah hop proxy tepercaya. Untuk frontend dan backend yang berbeda site, gunakan `COOKIE_SAME_SITE=none` dan `COOKIE_SECURE=true`, serta perhatikan kebijakan third-party cookie browser. Hosting pada site yang sama mendukung konfigurasi Lax.

## Struktur

```text
backend/
  prisma/               Schema, migration InnoDB, seed
  src/
    app.ts, server.ts   Routing, HTTP, lifecycle
    config.ts, http.ts Environment, Prisma, respons dan error
    modules/            Auth, sesi, katalog, fitting, storage,
                        avatar, rekomendasi, dan analytics
  tests/                Vitest dan Supertest
  docs/                 OpenAPI 3.1 dan Postman
```

- [OpenAPI](docs/openapi.json) memuat schema request dan response.
- [Koleksi Postman](docs/postman.json) memakai cookie jar. Isi `username`, `password`, dan ID koleksi seperlunya. Upload memerlukan pemilihan file lokal di Postman. Pakai event key baru untuk aktivitas baru.

## Endpoint

| Method | URL                                              | Operasi                                 |
| ------ | ------------------------------------------------ | --------------------------------------- |
| GET    | `/health`                                        | Check backend and MySQL                 |
| GET    | `/categories`                                    | List active categories                  |
| GET    | `/dresses/popular`                               | List popular active dresses             |
| GET    | `/dresses`                                       | List active dresses                     |
| GET    | `/dresses/:id`                                   | Get an active dress                     |
| GET    | `/dresses/:id/fitting`                           | Get fitting assets and alignment        |
| POST   | `/avatar/preview`                                | Generate avatar parameters              |
| POST   | `/sessions`                                      | Create or reuse an anonymous session    |
| GET    | `/sessions/current`                              | Get current anonymous session           |
| POST   | `/fitting-events`                                | Record an idempotent fitting event      |
| POST   | `/recommendations`                               | Rank eligible dresses                   |
| POST   | `/admin/auth/login`                              | Log in as admin                         |
| POST   | `/admin/auth/logout`                             | Revoke current admin session            |
| GET    | `/admin/auth/me`                                 | Get current admin                       |
| PATCH  | `/admin/auth/password`                           | Change password and revoke all sessions |
| GET    | `/admin/categories`                              | List admin categories                   |
| POST   | `/admin/categories`                              | Create category                         |
| GET    | `/admin/categories/:id`                          | Get category                            |
| PATCH  | `/admin/categories/:id`                          | Update category                         |
| DELETE | `/admin/categories/:id`                          | Deactivate category                     |
| GET    | `/admin/dresses`                                 | List admin dresses                      |
| POST   | `/admin/dresses`                                 | Create dress                            |
| GET    | `/admin/dresses/:id`                             | Get admin dress details                 |
| PATCH  | `/admin/dresses/:id`                             | Update dress                            |
| DELETE | `/admin/dresses/:id`                             | Deactivate dress                        |
| GET    | `/admin/dresses/:id/measurements`                | List size variations                    |
| POST   | `/admin/dresses/:id/measurements`                | Create size variation                   |
| PATCH  | `/admin/dresses/:id/measurements/:measurementId` | Update size variation                   |
| DELETE | `/admin/dresses/:id/measurements/:measurementId` | Remove size variation                   |
| GET    | `/admin/dresses/:id/images`                      | List images                             |
| POST   | `/admin/dresses/:id/images`                      | Upload or replace image                 |
| PATCH  | `/admin/dresses/:id/images/:imageId`             | Update image metadata                   |
| DELETE | `/admin/dresses/:id/images/:imageId`             | Remove image                            |
| GET    | `/admin/dresses/:id/anchors`                     | Get normalized fitting anchors          |
| PUT    | `/admin/dresses/:id/anchors`                     | Save normalized fitting anchors         |
| GET    | `/admin/analytics/overview`                      | Get catalog and visitor statistics      |
| GET    | `/admin/analytics/popular-dresses`               | Get ranked dress popularity             |
| GET    | `/admin/analytics/fitting-trends`                | Get daily UTC trends                    |
| GET    | `/admin/analytics/recommendations`               | Get recommendation statistics           |

List katalog dan kategori memakai `page` dan `limit` (maksimum 100). Katalog gaun juga menerima `search`, `categoryId`, `fittingReady`, `sortBy` (name, createdAt, updatedAt), dan `sortOrder` (asc, desc). Filter `status` tersedia pada list admin. Kategori nonaktif menyembunyikan gaun terkait dari katalog customer. Gaun aktif dapat masuk katalog saat belum siap fitting. Kesiapan mensyaratkan minimal satu variasi ukuran, aset fitting utama, dan anchor untuk aset tersebut.

## Kontrak SvelteKit

Untuk request browser, gunakan `credentials: "include"` dan tambahkan `X-CSRF-Protection: 1` pada POST, PATCH, PUT, dan DELETE. JSON memakai `Content-Type: application/json`. Biarkan browser membuat multipart boundary ketika memakai `FormData`. Login admin menyetel cookie HttpOnly dengan path `/admin`. `POST /sessions` menyetel cookie anonim dengan path `/`. Jalankan `POST /sessions` sebelum mencatat event atau meminta rekomendasi. Endpoint tersebut menggunakan kembali sesi aktif dan membuat sesi baru ketika cookie sudah kedaluwarsa. Untuk SSR, teruskan cookie dan header yang relevan secara eksplisit hanya ke host backend tepercaya, atau jalankan alur bersesi melalui browser.

Success memakai `success`, `message`, dan `data`, dengan `meta` pada hasil seperti pagination atau rekomendasi. Error memakai `error.code` dan, untuk kegagalan Zod, `error.details`. Respons 204 memiliki body kosong. Simpan `eventKey` yang sama ketika retry dan gunakan key baru untuk percobaan baru. `fitting_completed` mengonfirmasi overlay telah dirender oleh frontend dan wajib menyertakan `startedEventKey` dari event `fitting_started` untuk gaun yang sama dalam sesi tersebut. Key terdiri dari 8–64 karakter lowercase ASCII, angka, underscore atau hyphen. Popularitas menghitung sesi unik, sedangkan analytics tren juga menghitung event mentah.

Backend memakai token acak 256-bit dengan hash SHA-256 di database. Login baru mencabut sesi sebelumnya yang diberikan oleh browser. Logout mencabut sesi aktif dan perubahan password mencabut semua sesi admin. Bila akun dinonaktifkan lewat operasi database, ubah status admin dan isi `revoked_at` sesi aktifnya dalam satu transaksi. Retensi berjalan saat startup dan setiap jam. Batas default 90 hari berlaku untuk event dan hasil rekomendasi. Sesi anonim kedaluwarsa dapat dibersihkan setelah batas retensi aktivitas. Cookie sesi memakai masa berlaku tetap, default 8 jam untuk admin dan 24 jam untuk customer. Data ukuran tubuh dipakai dalam request dan tidak ditulis ke log atau database.

## Ukuran, aset, dan fitting

`bustCm`, `waistCm`, dan `hipCm` pada variasi ukuran adalah lingkar fisik pakaian. `lengthCm` adalah panjang bahu ke hem, `shoulderCm` adalah lebar bahu, dan `sleeveCm` adalah panjang lengan, dengan 0 untuk tanpa lengan. `bodyFit` menyimpan rentang tubuh yang didukung. Setiap dimensi berisi `minCm`, `maxCm`, `easeCm`, dan `toleranceCm`. Admin harus memastikan ukuran tubuh maksimum ditambah kelonggaran tidak melebihi lingkar pakaian. Metadata bust wajib, sementara waist dan hip opsional. Batas teknis avatar adalah tinggi 120–220 cm, berat 30–250 kg, bust 45–210 cm, waist 40–210 cm, dan hip 45–230 cm.

Gunakan `POST /admin/dresses/:id/images` dengan multipart field `file` dan `imageType` (catalog atau fitting). Metadata opsionalnya `isPrimary`, `sortOrder`, dan `replaceImageId` untuk mengganti gambar jenis yang sama. JPG, PNG, dan WebP statis diterima, hingga 8 MiB, dengan lebar dan tinggi masing-masing 64–4096 piksel dan maksimum 16 megapiksel. Aset fitting harus berupa PNG atau WebP dengan piksel transparan. Siapkan gambar gaun menghadap depan dengan model, manekin, dan latar dihapus oleh admin.

Masukkan anchor melalui PUT setelah aset fitting utama tersedia. Koordinat normalized [x, y] memakai origin kiri atas. Left dan right mengikuti sisi kiri dan kanan gambar. Backend memeriksa lebar bahu dan urutan neck, shoulder, bust, waist, hip, hem. Pergantian aset utama mencabut anchor lama. Frontend mengalikan koordinat dengan dimensi gambar asli, mengukur rasio jarak shoulder untuk skala X, memakai selisih vertikal neck–hip untuk skala Y, dan menerjemahkan neck gaun ke neck avatar. Metode ini memberi overlay 2D. Kualitas visual bergantung pada isolasi aset dan penempatan anchor. Efek kain dan kecocokan fisik memerlukan evaluasi tersendiri.

Database diubah secara transaksional sebelum aset lama dihapus. Bila hasil respons melaporkan `storageCleanupPending`, ambil public ID dari structured log lalu ulangi penghapusan melalui Cloudinary setelah memeriksa referensinya. Kegagalan Cloudinary saat konfigurasi belum terisi menghasilkan HTTP 503.

## Avatar parametrik

`POST /avatar/preview` mengembalikan input tervalidasi, viewBox `[0,0,300,700]`, lebar bagian tubuh, anchor tubuh, versi algoritma, dan sumber ukuran. Tinggi badan dinormalisasi dan dipakai untuk interpolasi posisi serta proporsi vertikal. Setiap lingkar torso dimodelkan sebagai penampang elips. Untuk rasio kedalaman terhadap lebar `r`, aproksimasi Ramanujan memberi lebar tampak depan `2 × keliling / (π × (3(1+r) − √((3+r)(1+3r))))` sebelum konversi cm ke unit SVG. Berat hanya menyesuaikan `r` dalam rentang 0,62–0,78. Lebar dibatasi agar terlihat stabil. Waist memakai bust × 0,81 dan hip memakai bust × 1,07 ketika tidak tersedia, dengan batas teknis dan label estimasi. Frontend dapat memakai pure function yang sama tanpa Express. Avatar adalah perkiraan visual berbasis proporsi.

## Rekomendasi hybrid

Kandidat adalah gaun aktif dalam kategori aktif dengan aset dan anchor valid. Setiap variasi ukuran diperiksa menggunakan ukuran aktual yang dikirim customer. Berat, tinggi, dan estimasi avatar tidak dipakai untuk scoring. Untuk dimensi `i`, `dᵢ` adalah jarak terhadap rentang tubuh. Di dalam rentang, `sᵢ = 1`. Di luar rentang tetapi masih dalam toleransi `tᵢ`, `sᵢ = 1 − 0,5 × dᵢ/tᵢ`. Apabila selisih melampaui toleransi atau tubuh lebih besar daripada lingkar fisik pakaian, variasi dikeluarkan. Bobot bust, waist, dan hip adalah 0,5, 0,3, dan 0,2. Skor dihitung dengan `C = Σ(wᵢ × sᵢ) / Σwᵢ` untuk dimensi aktual yang punya metadata. Variasi terbaik dipilih per gaun berdasarkan C, jumlah dimensi, lalu ID ukuran.

`P = U/Umax` memakai jumlah sesi anonim unik dengan `fitting_completed` pada jendela popularitas. `Umax` mencakup katalog aktif dan kategori aktif. `R = αC + βP` memakai bobot awal penelitian 0,7 dan 0,3, dengan jumlah bobot wajib 1. Saat cold start, P bernilai 0, bobot aktif menjadi 1 dan 0, dan respons menandai `popularityAvailable: false`. Urutan akhir memakai R turun, C turun, lalu ID gaun naik. Request limit maksimum 50. Status `compatible` berarti semua dimensi ada dan berada dalam rentang. `potentially_compatible` menandai toleransi atau dimensi opsional yang hilang. Variasi `incompatible` dan `insufficient_data` dikeluarkan sebelum scoring hybrid. Skor adalah peringkat heuristik, bukan probabilitas fitting fisik.

## Database dan analytics

- `admins` memiliki banyak `admin_sessions`. `categories` memiliki banyak `dresses`.
- `dresses` memiliki banyak `dress_images` dan `dress_measurements`, serta paling banyak satu `dress_anchors`. Foreign key gabungan memastikan anchor merujuk gambar dari gaun yang sama.
- `anonymous_sessions` memiliki banyak `fitting_events` dan `recommendation_logs`. Kedua tabel merujuk gaun. Log rekomendasi juga merujuk variasi ukuran selama ukuran masih tersedia, serta menyimpan skor, batch, peringkat, dan versi algoritma.
- Kategori dan gaun dinonaktifkan lewat DELETE sehingga riwayatnya tetap tersedia. Analytics membaca agregat database. `startDate` dan `endDate` adalah tanggal UTC, akhir inklusif, maksimal 366 hari. Default jendela mengikuti `POPULARITY_WINDOW_DAYS`. Metrik kategori dan katalog pada overview adalah kondisi saat ini. `uniqueSessions` menghitung sesi yang dibuat pada periode. Batch rekomendasi menghitung request yang menghasilkan setidaknya satu hasil. Angka tren dikembalikan untuk tanggal yang mempunyai event fitting.

## Pengujian

```powershell
npm run typecheck
npm run lint
npm run build
npm test
```

Untuk integrasi, buat database uji MySQL dengan nama berakhiran `_test`, terapkan migration, lalu berikan URL yang sama ke Vitest. Tes hanya membuat dan membersihkan fixture miliknya.

```powershell
$env:TEST_DATABASE_URL = 'mysql://USER:PASSWORD@127.0.0.1:3306/virtual_fashion_fitting_test'
$env:DATABASE_URL = $env:TEST_DATABASE_URL
npx prisma migrate deploy
npm test
Remove-Item Env:DATABASE_URL
Remove-Item Env:TEST_DATABASE_URL
```

Vitest membaca `TEST_DATABASE_URL` dari environment atau `.env`. Tanpa URL uji, Vitest menjalankan unit dan pengujian HTTP yang tidak perlu database. Untuk menjalankan pengujian Cloudinary langsung, isi kredensial akun development di .env, siapkan TEST_DATABASE_URL seperti di atas, dan jalankan perintah berikut. Tes mengunggah fixture PNG transparan, memeriksa hasil unduhan, mengganti aset, memeriksa invalidasi anchor, lalu menghapus aset uji.

```powershell
$env:TEST_CLOUDINARY = 'true'
npm test
Remove-Item Env:TEST_CLOUDINARY
```
