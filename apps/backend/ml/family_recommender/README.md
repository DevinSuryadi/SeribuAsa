# Rekomendasi tindakan dan pangan keluarga (1000 HPK)

Model yang memberi petugas faskes dua hal untuk setiap keluarga dampingan: **tindakan** (rujuk, pantau ulang, konseling, PMT) dan **kelompok pangan yang perlu dibeli**. Kelompok pangan dipetakan ke kategori katalog dan dilengkapi porsi kuota mingguan serta contoh keranjang produk.

| File | Isi |
| --- | --- |
| `train_family_recommender.ipynb` | Pembangkit data sintetis, label, pelatihan, evaluasi, uji skenario, dan ekspor. Jalankan dari atas ke bawah. |
| `data/synthetic_families.csv` | 8.000 keluarga: skor FIES, jumlah sasaran, petugas simulasi |
| `data/synthetic_members.csv` | ±10.900 sasaran (anak 0-23 bulan atau kehamilan) beserta 17 kolom label `food_*`/`act_*` |
| `artifacts/family_recommender_model.json` | Model hasil pelatihan |
| `artifacts/family_recommender_metrics.json` | Laporan evaluasi (per sasaran, per keluarga, skenario) |
| `../../app/services/family_recommender.py` | Modul runtime: fitur, kebijakan, aturan keamanan, inferensi, akumulasi keluarga, keranjang. Dipakai notebook **dan** backend. |
| `../../app/services/family_recommender_model.json` | Salinan model yang dimuat backend |

## Ringkasan rancangan

- Unit prediksi adalah **sasaran**. Hasil semua anak dan kehamilan dalam satu keluarga dijumlahkan, sehingga kebutuhan dan anggaran ikut terakumulasi.
- Ada satu logistic regression per keputusan per jenis sasaran (10 untuk anak, 8 untuk kehamilan). Inferensinya memakai Python standar, tanpa sklearn di runtime.
- Kebijakan program (sayur dan buah selalu dianjurkan; susu tidak untuk bayi di bawah 12 bulan; PMT anak hanya mulai 6 bulan) dan aturan keamanan (z-score < -3, LiLA anak < 11,5 cm, atau pemeriksaan kehamilan perlu ditinjau berarti wajib rujuk) ditegakkan oleh kode, bukan oleh model.
- `fr.load_model()` menolak model yang daftar fitur atau keputusannya berbeda dari modul, sehingga perbedaan training dan runtime langsung gagal.

## Di aplikasi

- `GET /api/v1/facilities/families/{id}/recommendation` (`app/services/facility_recommendation.py`) mengambil FIES terakhir, 2 pengukuran terakhir setiap anak, dan pemeriksaan kehamilan terakhir dari database. Porsi Rupiah per kelompok pangan dihitung dari sisa kuota mingguan keluarga.
- Halaman detail keluarga faskes (`FamilyDetail.tsx`) menampilkan hasilnya di kartu **Rekomendasi Tindakan** dan **Rekomendasi Pangan**.
- Setelah melatih ulang, salin model baru ke `app/services/family_recommender_model.json` (bagian 12 notebook melakukannya otomatis) lalu restart backend, karena model di-cache saat pertama dipakai.

## Memakai data nyata

Ekspor keputusan akhir petugas (misalnya dari `FamilyAidPlan.basis_snapshot`) ke dua CSV dengan kolom yang sama, set `REGENERATE_DATA = False`, lalu jalankan ulang notebook.

Aturan pangan di notebook adalah rancangan awal berdasarkan pedoman WHO dan Kemenkes, dan **perlu disahkan ahli gizi** (keputusan terbuka #4 di `idea.md`). Skor evaluasi menunjukkan seberapa setia model mengikuti pedoman tersebut, bukan dampak klinis di lapangan.
