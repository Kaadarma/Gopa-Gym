# Panduan Integrasi Business Intelligence & ML (`gopa_gym_bi_ml.py`)

Dokumen ini menjadi acuan teknis untuk mengintegrasikan hasil pipeline **Business Intelligence & Machine Learning** (`bi_dashboard_output.json`) ke dalam aplikasi **Gopa Gym** (`backend/` dan `frontend/`).

---

## 1. Arsitektur Alur Data

Tabel penampung analitik sudah tersedia di PostgreSQL melalui Prisma model **`DashboardAnalytics`** (`@@map("dashboard_analytics")`, satu baris dengan `id = 1`, `updated_at`, dan `payload jsonb`).

```text
[gopa_gym_bi_ml.py]  ──►  bi_dashboard_output.json
         │
         ▼  (UPDATE baris id = 1 pada tabel PostgreSQL)
[dashboard_analytics] (id = 1, updated_at, payload jsonb)
         │
         ▼  (GET /api/v1/analytics — terproteksi requireAdmin)
[backend/src/routes/analytics.routes.js]
         │
         ▼  (api.analytics.get() di frontend/src/lib/api.js)
[frontend/src/pages/admin/Analytics.jsx]
```

---

## 2. Integrasi Backend (`backend/`)

### 2.1. Buat Route Baru: `backend/src/routes/analytics.routes.js`

```js
const express = require('express')
const prisma = require('../db')

const router = express.Router()

// GET /api/v1/analytics
router.get('/', async (req, res, next) => {
  try {
    const row = await prisma.dashboardAnalytics.findUnique({
      where: { id: 1 },
    })

    if (!row || !row.payload || Object.keys(row.payload).length === 0) {
      return res.status(404).json({
        status: 'fail',
        message: 'Data analitik belum tersedia',
      })
    }

    return res.json({
      status: 'success',
      message: 'Data analitik berhasil dimuat',
      data: {
        updatedAt: row.updatedAt,
        payload: row.payload,
      },
    })
  } catch (err) {
    return next(err)
  }
})

module.exports = router
```

### 2.2. Daftarkan Route di `backend/src/routes/index.js`

Tambahkan tepat setelah `router.use('/reports', ...)` agar otomatis berada di bawah middleware `requireAdmin`:

```js
router.use('/reports', require('./reports.routes'))
router.use('/analytics', require('./analytics.routes'))
```

### 2.3. Verifikasi Endpoint

Jalankan backend lalu uji endpoint dengan token login admin:

```bash
curl -H "Authorization: Bearer <TOKEN_ADMIN>" http://localhost:3000/api/v1/analytics
```

- **HTTP `200`**: Data analitik berhasil dimuat (`data.updatedAt` dan `data.payload`).
- **HTTP `404`**: Baris `id = 1` belum diisi atau `payload` masih kosong `{}`.
- **HTTP `401`**: Token tidak ada atau kedaluwarsa.

---

## 3. Auto-Update SQL ke Tabel `dashboard_analytics`

Setiap kali `gopa_gym_bi_ml.py` selesai dijalankan dan menghasilkan `bi_dashboard_output.json`, perbarui baris `id = 1` di PostgreSQL.

### 3.1. Update Manual via SQL

```sql
INSERT INTO public.dashboard_analytics (id, payload, updated_at)
VALUES (1, '<ISI_FILE_bi_dashboard_output.json>'::jsonb, NOW())
ON CONFLICT (id)
DO UPDATE SET
  payload = EXCLUDED.payload,
  updated_at = NOW();
```

### 3.2. Contoh Update Otomatis Menggunakan `psql` (CLI)

```bash
psql "$DATABASE_URL" -c "
INSERT INTO public.dashboard_analytics (id, payload, updated_at)
VALUES (1, '$(cat bi_dashboard_output.json)'::jsonb, NOW())
ON CONFLICT (id)
DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW();
"
```

> **Catatan aturan `is_backfill`:**
> - Hitungan **member baru (`activation`)**, **perpanjangan (`renewal`)**, **member aktif**, dan **rasio retensi** tetap menyertakan data migrasi buku lama (`is_backfill = true`) selama `voided_at IS NULL`.
> - Rekap **pendapatan kasir** (`total_revenue`, `membership_revenue`) dan **training ML** tetap mengecualikan `is_backfill = true` agar uang lama dari buku tidak terhitung ganda. Nominal historis dari buku tetap tersedia di `backfill_membership_revenue`.

---

## 4. Integrasi Frontend (`frontend/`)

Frontend menggunakan **React 18 + Vite + Tailwind CSS** tanpa library chart eksternal tambahan (`recharts` / `lucide-react`). Semua komponen menggunakan design token bawaan repo (`bg-secondary`, `border-hairline`, `text-text`, `text-faint`, `text-lime`, `font-display`).

### 4.1. Tambahkan Helper di `frontend/src/lib/api.js`

Tambahkan properti `analytics` di dalam `export const api = { ... }`:

```js
  analytics: {
    get: () => request('/analytics'),
  },
```

### 4.2. Fallback JSON Lokal (Opsional untuk Demo Tanpa Backend)

Salin file output hasil Python ke:

```text
frontend/public/bi_dashboard_output.json
```

### 4.3. Pengambilan Data di `frontend/src/pages/admin/Analytics.jsx`

Gunakan `isApiConfigured()` agar konsisten dengan arsitektur repositori:

```jsx
import { useEffect, useState } from 'react';
import { api, isApiConfigured } from '../../lib/api';

const [biPayload, setBiPayload] = useState(null);
const [source, setSource] = useState('');
const [error, setError] = useState('');
const [loading, setLoading] = useState(true);

useEffect(() => {
  let active = true;
  async function loadAnalytics() {
    try {
      setLoading(true);
      if (isApiConfigured()) {
        const res = await api.analytics.get();
        if (active && res?.payload?.business_intelligence) {
          setBiPayload(res.payload);
          setSource('Live API');
          return;
        }
      }
      const localRes = await fetch('/bi_dashboard_output.json');
      if (!localRes.ok) throw new Error('Data analitik lokal belum tersedia');
      const localJson = await localRes.json();
      if (active) {
        setBiPayload(localJson);
        setSource('JSON Lokal');
      }
    } catch (err) {
      if (active) setError(err.message);
    } finally {
      if (active) setLoading(false);
    }
  }
  loadAnalytics();
  return () => { active = false; };
}, []);
```

---

## 5. Mapping Field `bi_dashboard_output.json` ke UI

| Komponen Tampilan | Path JSON di `payload` | Catatan Visual |
| :--- | :--- | :--- |
| **Pendapatan 30 Hari & Pertumbuhan** | `business_intelligence.kpi_summary.revenue_last_30_days`, `growth_30d_pct` | Format Rupiah singkat (Jt) + badge persentase. |
| **Prediksi ML Bulan Depan** | `ml_forecast.target_month`, `predicted_next_month_revenue`, `confidence_interval` | Tampilkan rentang `lower_bound` – `upper_bound`. |
| **Member Aktif & Retensi** | `kpi_summary.active_members_count`, `expiring_in_7_days_count`, `renewal_rate_pct` | Sudah mencakup data `is_backfill = true`. |
| **Tren 12 Bulan + Prediksi ML** | `business_intelligence.monthly_trend.slice(-12)` + `ml_forecast.predicted_next_month_revenue` | Grafik batang 12 bulan + 1 batang prediksi di paling kanan. |
| **Produk Terlaris & Prioritas Restock** | `business_intelligence.top_products_restock[]` | `name`, `qty_last_30d`, `unit`, `recommended_weekly_restock`, `restock_priority`. |
| **Jam Paling Ramai (Pengganti Heatmap)** | `business_intelligence.golden_hour.by_hour[]` | Grafik batang vertikal, sudah urut `06:00`–`21:00` WITA. |
| **Hari Paling Ramai (Pengganti Heatmap)** | `business_intelligence.golden_hour.by_day[]` | Grafik batang horizontal, sudah urut Senin–Minggu. |
| **Proporsi Metode Pembayaran** | `business_intelligence.kpi_summary.payment_methods` | `cash`, `qris`, `transfer`. |

---

## 6. Perintah Menjalankan Pipeline Data Science (Windows)

```bash
# 1. Sekali jalan (one-shot)
py gopa_gym_bi_ml.py --data-dir ./gopa_gym_dummy_data --output ./bi_dashboard_output.json

# 2. Mode pantau otomatis saat data berubah (interval 5 detik)
py gopa_gym_bi_ml.py --data-dir ./gopa_gym_dummy_data --output ./bi_dashboard_output.json --watch --interval 5

# 3. Simulasi tambah produk baru & auto-update (tanpa mengubah data asli)
py gopa_gym_bi_ml.py --data-dir ./gopa_gym_dummy_data --demo-update
```