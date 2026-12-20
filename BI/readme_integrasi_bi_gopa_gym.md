# Panduan Integrasi & Deploy Business Intelligence (BI) Gopa Gym

Modul **Business Intelligence & ML Forecast** (`BI/`) mengolah data transaksi, keanggotaan, produk, dan kehadiran (*check-in* member maupun tamu harian) dari database **Supabase PostgreSQL**, lalu menyimpan hasilnya dalam format JSON ke tabel `public.dashboard_analytics` pada baris **`id = 2`** (terpisah dari `id = 1` milik *Member Analytics*).

## 1. Struktur & Integrasi File (Full-Stack)

Berikut adalah daftar file utama yang ditambahkan dan dihubungkan agar modul BI berjalan penuh dari pipeline Python hingga tampil di dashboard aplikasi:

### A. Pipeline BI & Machine Learning (`BI/`)
* **`BI/gopa_gym_bi_ml.py`**: Skrip utama analitik BI (KPI pendapatan *real-time*, produk terlaris, jam sibuk operasional WITA gabungan *check-in* member + tamu harian) dan prediksi pendapatan *Machine Learning* (`Random Forest` & `Gradient Boosting`), termasuk fungsi `run_bi_pipeline()` untuk menarik data dari Supabase.
* **`BI/app.py`**: Worker FastAPI opsional untuk memicu pembaruan data BI secara manual/webhook (`POST /recalculate-bi/sync` dan `POST /webhook/recalculate-bi`).
* **`BI/requirements.txt`**: Daftar dependensi Python yang dibutuhkan oleh pipeline BI dan GitHub Actions.

### B. Otomatisasi Pipeline (`.github/workflows/`)
* **`.github/workflows/bi-update.yaml`**: Workflow GitHub Actions yang menjalankan `run_bi_pipeline()` dan melakukan *UPSERT* payload JSON ke tabel `public.dashboard_analytics` (`id = 2`) di Supabase secara terjadwal setiap hari maupun manual (*workflow_dispatch*).

### C. Integrasi Backend (`backend/`)
* **`backend/src/routes/analytics.routes.js`**: Menyediakan endpoint `GET /api/v1/analytics/bi` yang membaca baris `id = 2` dari tabel `dashboard_analytics` di Supabase dan mengembalikannya dalam format JSON ke frontend.
* **`backend/src/routes/index.js`**: Mendaftarkan rute `/analytics` agar dapat diakses melalui API utama backend.

### D. Integrasi Frontend (`frontend/`)
* **`frontend/src/components/BusinessIntelligence.jsx`**: Komponen UI utama tab *Business Intelligence* yang menampilkan 4 kartu KPI dalam tata letak 2x2 (*Analisis Revenue Real Time*, *Produk Terlaris*, *Target Bulan Prediksi*, *Total Proyeksi Revenue*), grafik batang jam sibuk operasional berdasarkan jam dan hari (WITA), serta tabel proyeksi pendapatan harian (dengan pembulatan angka prediksi).
* **`frontend/src/pages/admin/Analytics.jsx`**: Mengintegrasikan tab **Business Intelligence** berdampingan dengan tab **Member Analytics** pada halaman `/admin/analytics`.
* **`frontend/src/lib/api.js`**: Menambahkan fungsi pemanggilan API ke endpoint `GET /api/v1/analytics/bi` untuk mengambil data JSON dari backend.

## 2. Prasyarat & Instalasi Dependensi

Pastikan **Python 3.11+** dan **Node.js** sudah terpasang di perangkat lokal, lalu instal dependensi Python di folder `BI`:

```bash
cd BI

# Windows (disarankan menggunakan py launcher)
py -m pip install -r requirements.txt

# macOS / Linux
pip install -r requirements.txt
```

## 3. Cara Menjalankan di Lokal (Terhubung ke Supabase)

Untuk menguji dan menampilkan data BI *live* dari Supabase di lingkungan lokal:

### A. Konfigurasi Database Lokal

1. Buka **Supabase Dashboard** → **Project Settings** → **Database**.
2. Pada bagian **Connection string (URI)**, salin URI PostgreSQL (disarankan menggunakan mode **Session/Transaction Pooler**).
3. Pastikan file `.env` di folder `backend/` (dan `BI/` jika ingin menjalankan worker lokal) sudah berisi `DATABASE_URL` yang mengarah ke Supabase tersebut:

   ```env
   DATABASE_URL=postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres
   ```

### B. Menjalankan Pipeline BI Secara Lokal ke Supabase (Opsional)

Jika ingin langsung memproses data dari lokal dan melakukan *UPSERT* ke baris `id = 2` di Supabase tanpa menunggu GitHub Actions, jalankan dari folder `BI/`:

```bash
# Menggunakan FastAPI worker (BI/app.py)
py -m uvicorn app:app --reload --port 8001
```

Lalu kirim request `POST http://localhost:8001/recalculate-bi/sync` (via Postman/curl) untuk memperbarui baris `id = 2` di Supabase.

### C. Menjalankan Backend & Frontend Lokal

Agar hasil analisis dari Supabase (`id = 2`) tampil di dashboard lokal:

1. **Jalankan Backend** (dari folder `backend/`):

   ```bash
   cd backend
   npm run dev
   ```

   Backend akan berjalan di `http://localhost:3000` dan menyediakan endpoint `GET /api/v1/analytics/bi`.

2. **Jalankan Frontend** (buka terminal baru di folder `frontend/`):

   ```bash
   cd frontend
   npm run dev
   ```

   Buka browser ke `http://localhost:5173/admin/analytics` lalu pilih tab **Business Intelligence**.

## 4. Cara Deploy & Sinkronisasi Otomatis via GitHub Actions

Alur ini menggunakan workflow **`.github/workflows/bi-update.yaml`** untuk menarik data dari Supabase, melatih ulang model *Machine Learning* (`Random Forest` & `Gradient Boosting`), dan memperbarui baris `id = 2` secara otomatis tanpa perlu menyewa server worker 24 jam.

### Langkah-langkah Setup:

1. **Siapkan Secret `DATABASE_URL` di GitHub**
   * Buka repository GitHub proyek ini.
   * Masuk ke **Settings** → **Secrets and variables** → **Actions**.
   * Klik **New repository secret**:
     * **Name:** `DATABASE_URL`
     * **Secret:** Tempel *Connection string (URI)* PostgreSQL dari Supabase.
   * Klik **Add secret**.

2. **Jalankan Workflow Pertama Kali (Manual Trigger)**
   * Buka tab **Actions** di repository GitHub.
   * Pilih workflow **Update Gopa Gym BI Analytics** di panel kiri.
   * Klik tombol **Run workflow** → pilih branch utama (`main`) → klik **Run workflow**.

3. **Jadwal Otomatis (Cron)**
   * Setelah aktif, workflow akan berjalan otomatis setiap hari pada pukul **02:00 WITA** (`18:00 UTC`).

## 5. Verifikasi Koneksi & Hasil

1. **Cek Log GitHub Actions:**
   Pastikan langkah **Jalankan Pipeline BI & UPSERT ke Supabase (id = 2)** berstatus centang hijau dan menampilkan output:

   ```text
   SUKSES: dashboard_analytics id=2 diperbarui.
   Target bulan prediksi: YYYY-MM
   Prediksi pendapatan: ...
   ```

2. **Cek Tabel Supabase:**
   Buka **Table Editor** di Supabase → tabel `public.dashboard_analytics` → pastikan baris `id = 2` memiliki `updated_at` terbaru dan kolom `payload` berisi JSON valid.

3. **Cek Dashboard Aplikasi:**
   Refresh halaman **`http://localhost:5173/admin/analytics`** (atau URL produksi), lalu pastikan 4 kartu KPI (*Analisis Revenue Real Time*, *Produk Terlaris*, *Target Bulan Prediksi*, *Total Proyeksi Revenue*), grafik jam sibuk operasional (WITA), dan tabel proyeksi pendapatan harian tampil dengan data terbaru.