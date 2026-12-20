# Business Intelligence (BI) & ML Forecast — Gopa Gym

Dokumen ini menjelaskan layanan **Business Intelligence (BI)** di folder `BI/` dan alurnya sampai tampil di halaman admin **Analytics → Business Intelligence**.

## Ringkasan

BI adalah layanan Python terpisah dari backend Express. Ada dua cara menjalankannya:

1. **Layanan FastAPI (`BI/app.py`)** — menarik 9 tabel langsung dari Supabase PostgreSQL, menghitung BI, melatih model prediksi omzet, lalu menyimpan payload JSONB ke `dashboard_analytics` baris **`id = 2`**.
2. **Script CSV (`BI/gopa_gym_bi_ml.py`)** — membaca ekspor CSV dari folder lokal, lalu menulis file JSON. Cocok untuk mencoba pipeline tanpa database.

Baris `dashboard_analytics` **`id = 1`** dipakai oleh Member Analytics (`members-analytics/`) dan tidak disentuh oleh layanan ini.

## File di folder ini

| File | Keterangan |
| --- | --- |
| `app.py` | Layanan FastAPI: health check, webhook, sinkron manual, dan UPSERT ke Supabase. |
| `gopa_gym_bi_ml.py` | Engine BI & ML: load data, hitung KPI, training model, tulis JSON, dan fungsi `run_bi_pipeline()` untuk Supabase. |
| `requirements.txt` | Dependensi Python: pandas, numpy, scikit-learn, SQLAlchemy, psycopg. |
| `readme_integrasi_bi_gopa_gym.md` | Dokumen ini. |

## Alur integrasi

```text
Supabase PostgreSQL (9 tabel)
        │  SELECT * FROM public."<tabel>"
        ▼
BI/app.py  ──►  run_bi_pipeline()
        │            │
        │            ├── business_intelligence
        │            └── ml_forecast
        ▼
UPSERT dashboard_analytics (id = 2)
        │
        ▼
GET /api/v1/analytics/bi
        │
        ▼
frontend: api.analytics.bi()
        │
        ▼
BusinessIntelligence.jsx (tab Business Intelligence)
```

Endpoint layanan BI:

| Method | Path | Fungsi |
| --- | --- | --- |
| `GET` | `/` | Health check: status layanan, `target_row_id`, dan apakah `DATABASE_URL` sudah diatur. |
| `POST` | `/webhook/recalculate-bi` | Menjadwalkan hitung ulang di background (`BackgroundTasks`). |
| `POST` | `/recalculate-bi/sync` | Menghitung ulang lalu menyimpan langsung secara sinkron; mengembalikan `target_month` dan prediksi omzet. |

Jika environment variable `WEBHOOK_SECRET` diisi, endpoint POST wajib menyertakan header `x-webhook-secret` dengan nilai yang sama. Jika kosong, pengecekan secret dilewati.

## Environment variable

| Variabel | Wajib | Fungsi |
| --- | --- | --- |
| `DATABASE_URL` | Ya | Connection string PostgreSQL Supabase. Prefix `postgres://` / `postgresql://` dinormalisasi menjadi `postgresql+psycopg://`. |
| `WEBHOOK_SECRET` | Tidak | Secret untuk header `x-webhook-secret` pada endpoint POST. |

## Data masukan

Pipeline membaca 9 tabel:

```text
users
packages
products
members
memberships
payments
checkins
sales
sale_items
```

Pada mode layanan, `run_bi_pipeline()` menjalankan `SELECT * FROM public."<tabel>"` lewat SQLAlchemy. Pada mode CSV, file `--data-dir` harus berisi 9 file `<tabel>.csv` dengan nama yang sama.

## Aturan perhitungan

- Baris dengan `voided_at` terisi tidak dipakai, baik untuk membership maupun penjualan.
- `is_backfill = true` adalah data migrasi dari buku:
  - **ikut dihitung** untuk member baru, perpanjangan, member aktif, dan rasio retensi;
  - **tidak ikut dihitung** sebagai omzet kasir dan tidak dipakai untuk training ML;
  - nominalnya tetap disimpan terpisah di `backfill_membership_revenue`.
- Zona waktu tanggal dan jam adalah **WITA** (`Asia/Makassar`).
- Produk tidak di-hardcode. Penjualan dikelompokkan dari `products.kind`:
  - `visit` → tamu harian;
  - `goods` → produk/suplemen.
- Omzet total = membership non-backfill + tamu harian + produk.

## Struktur payload

Payload yang disimpan layanan FastAPI ke `dashboard_analytics` (`id = 2`):

```json
{
  "schema_version": "gopa-gym-bi-ml-v1.3-supabase",
  "updated_at": "2026-12-19T10:30:00.000Z",
  "business_intelligence": {
    "reference_date_wita": "2026-12-19",
    "kpi_summary": {},
    "monthly_trend": [],
    "top_products_restock": [],
    "golden_hour": {},
    "demographics": {}
  },
  "ml_forecast": {
    "target_month": "2027-01",
    "best_model": "Random Forest",
    "predicted_next_month_revenue": 0,
    "confidence_interval": {},
    "model_benchmark": [],
    "daily_forecast": []
  }
}
```

Script CSV mode menghasilkan field tambahan `data_fingerprint_sha256` dan memakai `schema_version` `gopa-gym-bi-ml-v1.2-backfill-aware`. Kolom `updated_at` dibuat dalam UTC.

### `business_intelligence`

- `kpi_summary`: omzet all-time, omzet 30 hari terakhir, pertumbuhan 30 hari, rata-rata omzet harian, member aktif, member yang habis dalam 7 hari, total member terdaftar, rasio perpanjangan, komposisi omzet, dan metode pembayaran (`cash`, `transfer`, `qris`).
- `monthly_trend`: rekap per bulan berisi omzet, member baru, perpanjangan, tamu harian, unit produk, dan jumlah hari tercatat.
- `top_products_restock`: penjualan per produk, penjualan 30 hari terakhir, rata-rata harian, rekomendasi stok mingguan, dan prioritas restock.
- `golden_hour`: hari/jam tersibuk, lima slot teratas, rekap per hari, rekap per jam, dan heatmap. Sumbernya check-in member dan penjualan tamu harian.
- `demographics`: sebaran gender dan kelompok umur member aktif.

### `ml_forecast`

Fitur yang dipakai:

- kalender: hari dalam minggu, tanggal, bulan, akhir pekan, periode gajian;
- tren waktu;
- lag omzet 1, 7, 14, dan 30 hari;
- rolling mean dan standar deviasi 7 hari;
- rolling mean 30 hari.

Model yang dibandingkan:

| Model | Konfigurasi |
| --- | --- |
| Random Forest | 150 estimator, `max_depth=8`, `random_state=42` |
| Gradient Boosting | 120 estimator, `max_depth=3`, `learning_rate=0.06`, `random_state=42` |

Model dengan **MAE terkecil** dipakai untuk memprediksi omzet harian sampai akhir bulan berikutnya. Nilai prediksi dibatasi dengan `upper_cap = max(2 × omzet harian tertinggi, 5 × rata-rata omzet harian)` dan tidak pernah negatif. Output berisi `target_month`, `best_model`, `predicted_next_month_revenue`, `confidence_interval`, `model_benchmark`, dan `daily_forecast`.

## Cara menjalankan

### Layanan FastAPI (Supabase)

```bash
cd BI
pip install -r requirements.txt

# Isi DATABASE_URL (dan opsional WEBHOOK_SECRET) di environment
uvicorn app:app --port 7861   # contoh port lokal, sesuaikan bila terpakai
```

Contoh pemanggilan:

```bash
curl http://localhost:7861/

# Hitung ulang dan simpan langsung
curl -X POST http://localhost:7861/recalculate-bi/sync \
  -H "x-webhook-secret: ${WEBHOOK_SECRET}"

# Hitung ulang di background
curl -X POST http://localhost:7861/webhook/recalculate-bi \
  -H "x-webhook-secret: ${WEBHOOK_SECRET}"
```

### Pipeline CSV (tanpa database)

```bash
cd BI
pip install -r requirements.txt

# Sekali jalan
py gopa_gym_bi_ml.py --data-dir ./data --output ./bi_dashboard_output.json

# Pantau perubahan CSV secara otomatis (SHA-256 fingerprint)
py gopa_gym_bi_ml.py --data-dir ./data --output ./bi_dashboard_output.json --watch --interval 5

# Simulasi penambahan produk dan transaksi baru
py gopa_gym_bi_ml.py --data-dir ./data --demo-update
```

| Argumen | Default | Fungsi |
| --- | --- | --- |
| `--data-dir` | `gopa_gym_data` | Folder berisi 9 CSV. |
| `--output` | `bi_dashboard_output.json` | Path file JSON hasil pipeline. |
| `--watch` | mati | Memantau perubahan CSV lewat SHA-256 fingerprint. |
| `--interval` | `5` | Interval pengecekan mode watch, dalam detik. |
| `--demo-update` | mati | Simulasi penambahan produk dan transaksi di folder sementara. |

Mode layanan menulis sendiri ke `dashboard_analytics` (`id = 2`) lewat UPSERT. Mode CSV hanya menulis file JSON; memindahkan isi file ke Supabase tetap langkah manual.

## Bagian frontend yang memakai payload

| Komponen UI | Sumber data |
| --- | --- |
| Kartu **Analisis Revenue (Real Time)** | `business_intelligence.kpi_summary.total_revenue_all_time` |
| Kartu **Produk Terlaris** | `business_intelligence.top_products_restock` (produk dengan `total_qty` terbesar) |
| Kartu **Target Bulan Prediksi** | `ml_forecast.target_month` |
| Kartu **Total Proyeksi Revenue** | jumlah `ml_forecast.daily_forecast[].predicted_revenue` |
| Grafik **Jam Sibuk** | `business_intelligence.golden_hour.by_hour` dan `by_day` |
| Tabel **Prediksi Harian** | `ml_forecast.daily_forecast` (maksimal 14 baris pertama) |

File terkait:

| File | Peran |
| --- | --- |
| `backend/src/routes/analytics.routes.js` | Route `GET /api/v1/analytics/bi`, membaca baris `id = 2`. |
| `frontend/src/lib/api.js` | Fungsi `api.analytics.bi()`. |
| `frontend/src/components/BusinessIntelligence.jsx` | Menampilkan KPI, jam sibuk, dan prediksi harian. |
| `frontend/src/pages/admin/Analytics.jsx` | Tab **Business Intelligence**. |

## Catatan

- Training ML membutuhkan riwayat harian yang cukup. Fitur `lag_30` dan `rolling_mean_30` membuang 30 hari pertama, sehingga data yang terlalu pendek bisa membuat proses training gagal.
- Pada mode CSV, `--watch` membandingkan fingerprint seluruh CSV. Selama isi file tidak berubah, output lama dipakai kembali.
- Data contoh tidak ikut repo. Folder `--data-dir` harus diisi ekspor CSV sendiri.
- UI menampilkan `data.source` jika ada, tetapi pipeline tidak menulis field `source`; fallback-nya adalah teks `Supabase PostgreSQL (Live)`.
- Belum ada test otomatis untuk layanan BI.
