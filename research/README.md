# Metode penelitian Beauty Glam by Alviqa

## Estimasi dan avatar

Model `geometry-1` adalah heuristik geometri awal yang belum dikalibrasi pada dataset antropometri. Referensi desain pada tinggi 166 cm dan berat 60 kg menggunakan dada 90, pinggang 74, pinggul 98 cm. Estimasi skala lingkar mengikuti akar rasio berat dibagi rasio tinggi. Ini merupakan pendekatan volume dengan asumsi bentuk dan densitas tetap. Referensi tersebut merupakan parameter desain, sehingga validasi terhadap ukuran responden tetap diperlukan. Nilai aktual selalu diutamakan. Semua kombinasi input tersedia melalui `/avatar/preview`. Hasil mencakup effectiveMeasurements, measurementSources, estimatedMeasurements dan kontur kiri/kanan.

## Fitting

Tujuh anchor lama tetap valid. Pasangan sisi dada, pinggang, pinggul bersifat opsional dan harus mengapit titik pusat pada level vertikal yang sama. Aset lengkap memakai mesh segitiga dengan transformasi affine per segitiga, shared vertices dan interpolasi smoothstep antarzona. Lebar lokal memakai kontur avatar, kelonggaran dan faktor pelestarian siluet. Rok mempertahankan skala dasar di batas bawah. Batas skala regional 0.55-1.8 kali skala dasar menjaga stabilitas. Preview customer, admin dan ekspor menggunakan SVG yang sama. Aset tujuh anchor memakai fallback affine dasar dan diberi keterangan pada studio. Admin perlu memasukkan titik tambahan berdasarkan foto. Titik tambahan tidak dibuat secara otomatis.

## Rekomendasi

Dimensi dada/pinggang/pinggul berbobot 0.5/0.3/0.2. Faktor keandalan heuristik aktual 1, estimasi 0.5. C = jumlah(w*q*s)/jumlah(w*q). Faktor keandalan ini merupakan konfigurasi baseline dan perlu dievaluasi. metadata.actualCount menyajikan kelengkapan secara terpisah dari skor. Dimensi aktual melampaui toleransi atau lingkar pakaian mengeluarkan kandidat. Dimensi estimasi menghasilkan penalti skor dan status berpotensi sesuai, tanpa penolakan fisik pasti. Skor dimensi di dalam rentang 1, dalam toleransi turun hingga 0.5, di luar toleransi 0. P dihitung dari sesi fitting selesai unik dibagi maksimum pada jendela 30 hari. Fixed hybrid memakai konfigurasi environment 0.7C+0.3P. Cold start menggunakan 1C+0P. Adaptive hybrid belum diaktifkan karena belum ada hasil validasi pendukung.

## Data dictionary

Dataset katalog memiliki satu baris per ukuran. Gaun tanpa ukuran mempunyai satu baris dengan measurement_id kosong. Identitas dress_id dan measurement_id sama di ketiga dataset. Satuan fisik menggunakan cm. Kolom rentang bust/waist/hip berakhiran minCm, maxCm, easeCm, toleranceCm. silhouette mengatur tingkat pelestarian volume pada fitting.

Dataset aktivitas memakai record_type event atau feedback. record_id unik bersama record_type. session_id merupakan identitas samaran yang masih dapat dihubungkan ke sesi internal, sehingga aksesnya dibatasi admin. Baris feedback terpisah menghindari penggandaan aktivitas akibat join. completed berarti aset berhasil dirender. visual, relevance, interest memakai skala 1-3. Ini adalah penilaian visual, relevansi dan minat. Feedback visual perlu dibedakan dari label kecocokan fisik yang dikumpulkan lewat prosedur penelitian.

Dataset rekomendasi memiliki satu baris per peringkat dalam recommendation_batch_id. metadata skor dimensi, sumber ukuran, actual_count dan bobot tersimpan sebagai JSON. Data lama mempunyai metadata kosong. Angka tubuh mentah pelanggan tidak disimpan. feedback_relevance mengambil satu feedback terkait batch dan gaun tanpa menggandakan hasil. Waktu CSV memakai UTC dan UTF-8 BOM. Sel teks berpotensi formula diberi awalan apostrof. Filter tanggal bersifat inklusif. Ukuran/akun/token/secret autentikasi tidak diekspor.

## Eksperimen

Unduh ketiga CSV melalui menu Dataset. Lengkapi label independen per pasangan batch/gaun dalam labels.csv dengan kolom recommendation_batch_id,dress_id,relevance (0 tidak relevan, 1 cukup, 2 sangat relevan). size_violation opsional memerlukan penilaian ukuran aktual yang dikumpulkan dengan persetujuan. Untuk evaluasi di luar kandidat yang tampil, kumpulkan kandidat lengkap dan label yang sebanding. Recall dalam script merupakan recall pada kumpulan kandidat yang telah dilabeli.

Jalankan `python research/evaluate.py recommendations.csv labels.csv --split-date 2027-01-01 --catalog-size 100 --k 5`, sesuaikan nama file, tanggal dan jumlah katalog aktual. Script memilih alpha dari 0 hingga 1 dengan langkah 0.1 berdasarkan NDCG validasi, kemudian menghitung hasil test terpisah, content-only, popularity-only dan fixed hybrid. Script menghasilkan Precision@K, NDCG@K, Recall@K, coverage, size violation rate jika tersedia, dan waktu reranking. Batches validasi/test wajib tersedia. Waktu reranking perlu dilengkapi pengukuran end-to-end API untuk penelitian performa. Popularitas harus dihitung berdasarkan informasi sebelum waktu rekomendasi. Dataset log menyimpan snapshot skor saat rekomendasi dibuat.

Pengujian estimasi perlu data pasangan estimasi/aktual dengan persetujuan penelitian untuk menghitung MAE/RMSE per dimensi. Pengujian visual fitting memerlukan beberapa desain dan proporsi serta penilaian MUA. Hasil eksperimen belum tersedia. Konfigurasi production tetap baseline hingga hasil validasi independen mendukung perubahan.

## Endpoint tambahan

POST /feedback, GET /admin/datasets, GET /admin/datasets/:type, GET /admin/datasets/:type/export, GET /admin/analytics/preferences. Tipe dataset catalog, activity, recommendations. Seluruh endpoint admin memerlukan cookie admin. Filter startDate/endDate berlaku pada aktivitas/rekomendasi. Retensi feedback mengikuti RETENTION_DAYS, default 90 hari.
