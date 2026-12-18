# Siluet · Virtual Fashion Fitting Avatar 2D

Frontend SvelteKit untuk katalog gaun, avatar parametrik, fitting virtual, rekomendasi, dan pengelolaan koleksi MUA. Nama **Siluet** adalah identitas bawaan yang dapat diubah melalui environment. Foto editorial beranda dibuat khusus sebagai ilustrasi. Foto produk dan aset fitting berasal dari katalog backend.

## Menjalankan

Node.js 22.17+, 24, atau 26 dan backend proyek yang sudah terhubung ke MySQL dan Cloudinary. Jalankan backend pada `http://localhost:5000` sebelum membuka frontend.

```powershell
cd frontend
npm ci
Copy-Item .env.example .env
npm run dev
```

Buka `http://localhost:5173`. Untuk produksi, jalankan `npm run build` lalu `npm start`. Contoh environment menjalankan build pada `localhost:5173` dengan `ORIGIN=http://localhost:5173`. Jika origin frontend berubah, perbarui `ORIGIN` serta `FRONTEND_ORIGIN` di backend dan sesuaikan konfigurasi cookie dengan HTTPS serta site deployment.

| Variabel               | Kegunaan                                | Nilai bawaan            |
| ---------------------- | --------------------------------------- | ----------------------- |
| `PUBLIC_BACKEND_URL`   | Origin Express                          | `http://localhost:5000` |
| `PUBLIC_BRAND_NAME`    | Nama yang tampil pada website dan admin | Siluet                  |
| `PUBLIC_BRAND_CONTACT` | Informasi kontak opsional pada footer   | Kosong                  |

## Struktur dan halaman

```text
frontend/
  src/
    app.css                 Token visual, UI dasar, responsivitas
    env.ts                  Konfigurasi public environment
    lib/                    HTTP, sesi, skema, geometri, komponen publik dan admin
    routes/(site)/          Beranda, katalog, detail, privasi, studio fitting
    routes/admin/           Login, guard admin, dashboard, editor dan statistik
  static/images/            Foto editorial beranda
  tests/                    Vitest dan Playwright
  vite.config.ts            SvelteKit, adapter Node, Tailwind
```

| URL                                        | Halaman                                                                         |
| ------------------------------------------ | ------------------------------------------------------------------------------- |
| `/`                                        | Beranda, koleksi pilihan, panduan fitting, dan popularitas aktual bila tersedia |
| `/catalog`                                 | Katalog, pencarian, filter, sorting dan pagination                              |
| `/catalog/:id`                             | Foto, detail gaun, variasi ukuran dan tautan fitting                            |
| `/fitting?dress=:id`                       | Studio fitting. Parameter gaun opsional dan ukuran tubuh berada di memori       |
| `/privacy`                                 | Penggunaan ukuran tubuh dan sesi                                                |
| `/admin/login`                             | Login admin                                                                     |
| `/admin`                                   | Ringkasan statistik                                                             |
| `/admin/categories`                        | Pengelolaan kategori                                                            |
| `/admin/dresses`                           | Pengelolaan dan filter katalog gaun                                             |
| `/admin/dresses/new`, `/admin/dresses/:id` | Informasi, variasi ukuran, foto, anchor dan publikasi                           |
| `/admin/analytics`                         | Tren, periode tanggal, popularitas dan rekomendasi                              |
| `/admin/settings`                          | Profil, ubah kata sandi, dan logout                                             |

## Integrasi backend

Klien HTTP menggunakan Fetch, pembatalan permintaan, timeout, respons error terpusat, JSON dan multipart. Request bersesi di browser menyertakan credentials. Mutasi menyertakan header `X-CSRF-Protection: 1`. Halaman publik memakai SSR untuk data katalog. Admin memeriksa `/admin/auth/me` di browser sebelum menampilkan layout terlindungi agar browser dapat mengirim cookie admin yang dikelola Express. Token tidak disimpan di penyimpanan frontend.

| Area              | Endpoint Express                                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------------------ |
| Katalog           | GET `/categories`, `/dresses`, `/dresses/popular`, `/dresses/:id`, `/dresses/:id/fitting`              |
| Studio            | POST `/sessions`, `/avatar/preview`, `/fitting-events`, `/recommendations` dan GET `/sessions/current` |
| Sesi admin        | GET `/admin/auth/me`, POST `/admin/auth/login`, `/admin/auth/logout`, PATCH `/admin/auth/password`     |
| Kategori dan gaun | GET/POST `/admin/categories` dan `/admin/dresses`, GET/PATCH/DELETE pada masing-masing `/:id`          |
| Variasi ukuran    | GET/POST `/admin/dresses/:id/measurements`, PATCH/DELETE `/:measurementId`                             |
| Foto dan aset     | GET/POST `/admin/dresses/:id/images`, PATCH/DELETE `/:imageId`                                         |
| Anchor            | GET/PUT `/admin/dresses/:id/anchors`                                                                   |
| Analytics         | GET `/admin/analytics/overview`, `/popular-dresses`, `/fitting-trends`, `/recommendations`             |

## Avatar dan fitting

`AvatarStage.svelte` menggambar mannequin dengan path dari parameter geometri dan anchor hasil `/avatar/preview`. Dada, pinggang, pinggul, kepala dan anggota tubuh memakai dimensi masing-masing. ViewBox asal berasal dari backend dan diperluas jika overlay melebihi batas avatar. Estimasi pinggang atau pinggul diberi label saat input opsional kosong.

Overlay SVG mengalikan koordinat ternormalisasi dengan dimensi asli gambar, memakai rasio jarak bahu untuk skala X, selisih vertikal leher–pinggul untuk skala Y, lalu menerjemahkan leher gaun ke leher avatar. Penyelarasan mengikuti kontrak backend berupa overlay 2D affine. Gaun dapat diganti tanpa meminta avatar baru. Aktivitas dimulai memakai key unik dan event selesai dikirim setelah elemen SVG memuat gambar dan frame dirender. Retry error jaringan memakai key yang sama. Rekomendasi ditampilkan dari respons algoritma backend. Ekspor merender SVG ke Canvas dan menghasilkan PNG jika gambar dapat diambil melalui CORS.

Editor anchor menghitung posisi dari bounding box **gambar** saat itu, termasuk pergeseran dan zoom. Geser marker, klik pada gambar, atau masukkan nilai X/Y. Penyimpanan membutuhkan tujuh anchor dan mereferensikan ID aset aktif. Preview editor dan studio customer memakai `AvatarStage` yang sama. Mengganti aset utama memerlukan pengaturan ulang anchor sesuai perilaku backend.

Backend mendukung publikasi gaun katalog yang fitting-nya belum siap. Editor menampilkan kesiapan ukuran, aset dan anchor secara terpisah. Rekomendasi saat ini tidak mengembalikan nama kategori. Antarmuka menggunakan kategori dari data katalog atau meminta detail gaun yang belum dimuat.

Di **Admin → Katalog Gaun → Tambah gaun**, foto katalog dan aset fitting bisa dipilih sejak formulir awal. Gaun disimpan sebelum unggah gambar. Jika unggahan gagal, gunakan **Lanjutkan unggah** untuk melengkapi gaun yang sudah dibuat, atau pilih **Buka editor gambar** untuk mengelola berkas dari editor.

## Verifikasi

Verifikasi workspace mencakup tes geometri dan validasi, serta alur Playwright customer, mobile, proteksi admin, editor anchor, dan mutasi katalog dengan backend serta Cloudinary nyata. Tes mutasi admin memakai kategori, gaun, dan gambar sementara.

```powershell
npm run check
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Playwright memakai backend Express nyata dan minimal satu gaun yang siap fitting. Untuk tes admin, berikan `E2E_ADMIN_USERNAME` dan `E2E_ADMIN_PASSWORD` melalui environment lokal. Tes mutasi admin juga membutuhkan `E2E_MUTATION_SLUG` unik dan memakai aset PNG contoh proyek. Jalankan tes tersebut hanya jika basis data development boleh diberi fixture sementara. Hapus fixture yang dibuat setelah verifikasi.

Avatar dan overlay merupakan visualisasi perkiraan. Akurasi visual dipengaruhi kualitas aset dan penempatan anchor. Pengiriman gambar dan ekspor memerlukan akses Cloudinary aktif dari browser.
