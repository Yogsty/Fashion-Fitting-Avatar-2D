# Beauty Glam by Alviqa · Virtual Fashion Fitting Avatar 2D

Frontend SvelteKit untuk katalog gaun, avatar parametrik, fitting virtual, rekomendasi, dan pengelolaan koleksi MUA. Nama **Beauty Glam by Alviqa** adalah identitas bawaan yang dapat diubah melalui environment. Foto editorial beranda dibuat khusus sebagai ilustrasi. Foto produk dan aset fitting berasal dari katalog backend.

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
| `PUBLIC_BRAND_NAME`    | Nama yang tampil pada website dan admin | Beauty Glam by Alviqa   |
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

## Avatar, rekomendasi dan penelitian

Tinggi dan berat badan wajib. Dada, pinggang dan pinggul opsional dalam bagian ukuran tambahan. Backend menghasilkan ukuran efektif dan sumber aktual/estimasi melalui satu model geometri. Avatar SVG memiliki kontur independen. Rekomendasi memperhitungkan sumber ukuran serta menampilkan alasan hasil.

Editor anchor mendukung tujuh titik utama dan enam titik sisi opsional. Aset lengkap memakai mesh affine regional dengan pelestarian siluet serta kelonggaran. Aset lama memakai fallback. Preview admin, studio dan ekspor menggunakan AvatarStage yang sama.

Feedback opsional terintegrasi dengan fitting dan rekomendasi. Statistik mencakup preferensi kategori, feedback, ukuran rekomendasi, pemilihan rekomendasi dan penyelesaian fitting. Menu admin Dataset (`/admin/datasets`) menyediakan preview serta tiga ekspor CSV dari database utama. Katalog memiliki satu baris per variasi ukuran. Aktivitas dan feedback memakai record terpisah. Rekomendasi menyimpan snapshot skor dan sumber ukuran tanpa nilai tubuh mentah.

Di Admin > Katalog Gaun > Tambah gaun, foto dan aset bisa dipilih sejak formulir awal. Gaun disimpan sebelum unggah. Gunakan Lanjutkan unggah bila gambar gagal dikirim.

Lihat [metode dan data dictionary](../research/README.md) serta [script evaluasi](../research/evaluate.py) untuk eksperimen terpisah.

## Verifikasi

```powershell
npm run check
npm run lint
npm run build
```

Buka website untuk memeriksa katalog, studio fitting, rekomendasi, serta pengelolaan gaun melalui backend dan Cloudinary.

Avatar dan overlay merupakan visualisasi perkiraan. Akurasi visual dipengaruhi kualitas aset dan penempatan anchor. Pengiriman gambar dan ekspor memerlukan akses Cloudinary aktif dari browser.
