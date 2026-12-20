# Gopa Gym

Aplikasi manajemen membership untuk Gopa Gym di Manggis, Karangasem, Bali. Admin gym bisa mencatat anggota dan paket, mengaktifkan membership, mencatat check-in lewat kode QR, mencatat transaksi kasir, dan melihat rekap serta analitik pemasukan. Anggota punya kartu QR sendiri, dan pengunjung bisa bertanya lewat chatbot.

Dibuat oleh tim A26-CS154 (Muscle Memory) untuk Capstone Project Asah 2026.

Aplikasi: https://gopagym.my.id

## Fitur

**Admin**

- Kelola data anggota: kode anggota otomatis (`GPA-xxxx`), pencarian, foto profil, dan akun login member.
- Kelola paket membership.
- Aktivasi dan perpanjangan membership beserta pembayarannya.
- Check-in dengan memindai kode QR anggota. Membership yang sudah habis dan check-in ganda di hari yang sama ditolak.
- Kasir untuk penjualan produk dan pemasukan lain, termasuk pembatalan transaksi.
- Rekap pemasukan harian, bulanan, dan tahunan.
- Analitik anggota dan Business Intelligence (prediksi pendapatan dan jam sibuk).

**Member**

- Kartu anggota dengan kode QR dan status membership.
- Ganti password.

**Umum**

- Halaman publik berisi informasi paket dan fasilitas gym.
- Chatbot untuk tanya jawab seputar gym dan rekomendasi program latihan.
- Lupa password lewat tautan yang dikirim ke email.

## Tim

| Nama | Learning path |
|---|---|
| I Made Dwira Dwijanata | Data Science |
| Jason Adriel Gerard Abidano | Data Science |
| I Wayan Juana Satya Adinata | Gen AI |
| Putu Eka Darma Putra | Full Stack |
| Anak Agung Ngurah Bramanda Maha Saputra | Full Stack |
| Bintang Ilham Pratama | Full Stack |

## Tech stack

| Bagian | Teknologi |
|---|---|
| Frontend | React 18, Vite 5, Tailwind CSS 3 |
| Backend | Node.js 22, Express 5, Prisma 7, PostgreSQL di Supabase |
| Chatbot | Python 3.11, FastAPI, IndoBERT, Gemini |
| Analitik dan BI | Python 3.11, FastAPI, pandas, scikit-learn |
| Deploy | VPS SumoPod (Nginx dan PM2), Render |

## Struktur folder

```
frontend/           aplikasi web (React + Vite)
backend/            REST API (Express + Prisma)
chatbot/            layanan chatbot asisten virtual (Python, IndoBERT + Gemini)
members-analytics/  layanan analitik anggota (Python, FastAPI)
BI/                 pipeline Business Intelligence dan prediksi pendapatan
docs/               kontrak API, ERD, dan panduan deploy
.github/            pipeline CI
.githooks/          hook pre-commit untuk cek kredensial
```

## Dokumentasi

| Dokumen | Isi |
|---|---|
| [docs/api-contract.md](docs/api-contract.md) | Kontrak API antara frontend dan backend |
| [docs/erd.md](docs/erd.md) | Skema database (ERD) |
| [docs/deployment.md](docs/deployment.md) | Cara deploy ke VPS |
| [backend/README.md](backend/README.md) | Setup backend, database, dan pengujian dengan Postman |
| [backend/postman/gopa-gym.postman_collection.json](backend/postman/gopa-gym.postman_collection.json) | Koleksi Postman untuk menguji API |
| [chatbot/README.md](chatbot/README.md) | Alur chatbot, model intent, dan hasil evaluasinya |
| [members-analytics/README.md](members-analytics/README.md) | Analitik anggota dan format datanya |
| [BI/readme_integrasi_bi_gopa_gym.md](BI/readme_integrasi_bi_gopa_gym.md) | Business Intelligence dan prediksi pendapatan |

## Prasyarat

- Node.js 22 untuk backend, Node.js 20 untuk frontend (sesuai CI)
- npm
- Python 3.11 untuk chatbot, analitik, dan BI, hanya jika mengerjakan bagian itu. Untuk chatbot, pakai conda env `ml-dl`.
- Akun Supabase, hanya jika ingin menjalankan backend dengan database
- API key Google AI Studio (`GEMINI_API_KEY`) dan token Hugging Face, hanya untuk chatbot

## Frontend

Semua perintah dijalankan di folder `frontend/`.

```bash
cd frontend
npm ci
npm run dev            # dev server Vite
npm run build          # build produksi ke dist/
npm run preview        # preview hasil build
npm run check:secrets  # cek kredensial yang ter-commit
```

Variabel environment dibaca di `frontend/src/lib/config.js`, dan contohnya ada di `frontend/.env.example`. Salin ke `frontend/.env.local` lalu sesuaikan. Jangan commit file `.env` berisi nilai asli.

### Mode data

- **Tanpa backend** (default): `VITE_API_URL` kosong. Data disimpan di browser (localStorage), cocok untuk mencoba tampilan. Produk, pemasukan lain, dan analitik tidak tersedia di mode ini.
- **Dengan backend**: isi `VITE_API_URL` di `frontend/.env.local`, contoh `VITE_API_URL=http://localhost:3000`. Login, paket, anggota, membership, check-in, produk, transaksi, dan analitik diambil dari backend.

Isi `VITE_CHATBOT_URL` jika ingin chatbot memakai layanan chatbot. Jika kosong, chatbot memakai pencocokan kata kunci lokal.

## Backend

Semua perintah dijalankan di folder `backend/`.

> [!WARNING]
> Pakai database Supabase milik sendiri untuk development. Database bersama tim berisi data anggota asli: jangan jalankan seed ke database itu. Migrasi untuk database itu mengikuti [Changing the schema](backend/README.md#changing-the-schema).

1. Install dependensi:

   ```bash
   npm install
   ```

2. Salin `.env.example` menjadi `.env`, lalu isi `DATABASE_URL` dan `DIRECT_URL` dari Supabase (menu **Connect → ORMs → Prisma**) dan `JWT_SECRET`. Isi `SEED_ADMIN_PASSWORD` jika ingin menjalankan seed. Penjelasan variabel lainnya ada di [backend/README.md](backend/README.md#environment-setup).

3. Terapkan migrasi dan isi data contoh:

   ```bash
   npx prisma migrate deploy
   npx prisma db seed
   ```

4. Jalankan server:

   ```bash
   npm run dev
   ```

5. Cek server: buka `http://localhost:3000/api/v1/health`. Responsnya harus `status: success`.

6. Uji API dengan koleksi Postman di `backend/postman/`. Caranya ada di [Testing with Postman](backend/README.md#testing-with-postman).

Jika `/api/v1/packages` mengembalikan error 500 dengan pesan `client password must be a string`, berarti `.env` belum diisi atau `DATABASE_URL` kosong.

## Chatbot

Layanan chat asisten virtual yang berdiri sendiri (bukan bagian dari backend Express). Frontend memanggilnya lewat backend (`POST /api/v1/chat`), dan backend menyimpan tiap pertanyaan ke tabel `chat_logs`. Alurnya: teks user → klasifikasi intent dengan IndoBERT → guardrail medis → jawaban dari template statis, knowledge base (lewat Gemini), atau slot filling rekomendasi program latihan.

```bash
cd chatbot
pip install -r requirements.txt      # Python 3.11
uvicorn chatbot_api:app --port 8000  # API, butuh GEMINI_API_KEY + akses model
python chatbot.py                    # CLI untuk coba-coba lokal
```

Endpoint utama:

```
GET  /health   -> {"status": "ok"}
POST /chat     -> {"session_id", "intent", "confidence", "jawaban"}
# payload: {"message": "harga paket?", "session_id": "opsional"}
```

Model IndoBERT tidak ikut repo (`.gitignore`): di lokal diambil dari `models/Transformers/indobert_intent/`, di deploy dari Hugging Face (`CHATBOT_MODEL_NAME`, repo private perlu `HF_TOKEN`).

Detail teknis (routing, 14 intent, slot filling, konfigurasi env, troubleshooting) ada di [chatbot/README.md](chatbot/README.md).

## Member Analitik dan BI

Layanan *backend* berbasis **FastAPI** dan **Python** yang berfungsi mengolah data transaksi keanggotaan (*membership*) Gopa Gym dari **Supabase PostgreSQL**, menjalankan model *Machine Learning* (*Linear Regression* & *Logistic Regression*), serta menyimpan hasil analitik dan prediksi ke dalam tabel `public.dashboard_analytics` (`id = 1`) untuk dikonsumsi oleh Dashboard Admin.

### Arsitektur & Alur Kerja

1. **Trigger Otomatis:** Setiap kali terjadi penambahan/perubahan data pembayaran atau keanggotaan di Supabase, **Supabase Database Webhook** mengirim request `POST` ke endpoint `/webhook/recalculate` dengan header `x-webhook-secret`.
2. **Background Worker:** FastAPI menerima request, memvalidasi *secret*, lalu menjalankan `pipeline.py` di latar belakang (*BackgroundTasks*).
3. **Data Cleaning & ML Pipeline:**
   - Menarik data transaksi valid (`voided_at IS NULL` dan `deleted_at IS NULL`) melalui SQL `JOIN` tabel `memberships`, `members`, dan `payments`.
   - Menyatukan variasi penulisan nama member dari buku catatan lama menggunakan kamus `ALIASES`.
   - Menghitung KPI, tren bulanan, sebaran demografi desa, dan pola pembayaran mingguan.
   - Melatih **Linear Regression** untuk *forecasting* jumlah transaksi bulan berikutnya.
   - Melatih **Logistic Regression** (berbasis fitur RFM) untuk menghitung probabilitas perpanjangan (*renewal*) setiap member serta mengelompokkannya ke segmen: `Loyalist (Peluang Tinggi)`, `Potensial (Perlu Pengingat)`, atau `Berisiko Churn (Butuh Promo)`.
4. **Penyimpanan Snapshot:** Hasil akhir di-`UPSERT` dalam format `JSONB` ke tabel `public.dashboard_analytics` (`id = 1`).
5. **Konsumsi Website (Frontend):** Backend membaca baris `id = 1` lewat `GET /api/v1/analytics/dashboard`, lalu Dashboard Admin menampilkannya. Frontend tidak memanggil server ML ini secara langsung.

### Struktur folder `members-analytics/`

```text
members-analytics/
├── app.py                 # Entrypoint FastAPI (health check & webhook endpoint)
├── pipeline.py            # Logika data cleaning, agregasi KPI, dan model ML
├── evaluate_models.py     # Skrip evaluasi performa model
├── json_contract.json     # Skema kontrak JSON untuk tabel dashboard_analytics
├── requirements.txt       # Daftar dependensi Python
├── Dockerfile             # Konfigurasi container untuk deployment di Render
└── README.md              # Dokumentasi ini
```

### BI

`BI/` berisi layanan Business Intelligence dan prediksi pendapatan yang menulis ke baris `id = 2` pada tabel `dashboard_analytics`. Baris `id = 1` tetap milik Member Analytics.

Alurnya:

1. **Data:** `run_bi_pipeline()` di `BI/gopa_gym_bi_ml.py` menarik 9 tabel Supabase: `users`, `packages`, `products`, `members`, `memberships`, `payments`, `checkins`, `sales`, dan `sale_items`.
2. **Aturan hitung:** baris dengan `voided_at` terisi diabaikan; data `is_backfill = true` ikut dihitung untuk member baru, perpanjangan, member aktif, dan retensi, tetapi tidak masuk omzet kasir maupun training ML. Tanggal memakai WITA. Produk dibagi dari `products.kind` (`visit` untuk tamu harian, `goods` untuk produk) tanpa daftar produk yang di-hardcode.
3. **BI:** `business_intelligence` berisi `kpi_summary`, `monthly_trend`, `top_products_restock`, `golden_hour`, dan `demographics`.
4. **ML:** **Random Forest** dan **Gradient Boosting** dibandingkan berdasarkan MAE. Model terbaik memprediksi omzet harian sampai akhir bulan berikutnya (`ml_forecast.daily_forecast`) beserta `confidence_interval`. Nilai prediksi dibatasi `upper_cap` agar tidak melonjak.
5. **Simpan:** `BI/app.py` (FastAPI) menjalankan pipeline lalu melakukan UPSERT payload JSONB ke `dashboard_analytics` (`id = 2`):
   - `GET /` — health check dan status konfigurasi database.
   - `POST /webhook/recalculate-bi` — menjadwalkan hitung ulang di background.
   - `POST /recalculate-bi/sync` — hitung ulang langsung secara sinkron.
   - Jika env `WEBHOOK_SECRET` diisi, kedua endpoint POST mewajibkan header `x-webhook-secret`.
6. **Tampil:** backend membaca baris `id = 2` lewat `GET /api/v1/analytics/bi`, frontend memanggilnya lewat `api.analytics.bi()`, lalu `BusinessIntelligence.jsx` menampilkannya di tab Business Intelligence halaman Analytics.

Menjalankan BI:

```bash
cd BI
pip install -r requirements.txt

# Layanan FastAPI, butuh DATABASE_URL; WEBHOOK_SECRET opsional
uvicorn app:app --port 7861   # contoh port lokal, sesuaikan bila terpakai

# Atau pipeline CSV manual tanpa webhook
py gopa_gym_bi_ml.py --data-dir ./data --output ./bi_dashboard_output.json
py gopa_gym_bi_ml.py --data-dir ./data --output ./bi_dashboard_output.json --watch --interval 5
py gopa_gym_bi_ml.py --data-dir ./data --demo-update
```

Output pipeline CSV memakai schema `gopa-gym-bi-ml-v1.2-backfill-aware` dengan `data_fingerprint_sha256`, sedangkan payload dari layanan Supabase memakai `gopa-gym-bi-ml-v1.3-supabase`. Detail lengkap ada di [BI/readme_integrasi_bi_gopa_gym.md](BI/readme_integrasi_bi_gopa_gym.md).

### Menjalankan di lokal

```bash
cd members-analytics
pip install -r requirements.txt   # Python 3.11
uvicorn app:app --port 7860       # butuh DATABASE_URL
```

Layanan ini menulis ke database yang ditunjuk `DATABASE_URL`, jadi pakai database milik sendiri saat mencoba di lokal. Detailnya ada di [members-analytics/README.md](members-analytics/README.md) dan [BI/readme_integrasi_bi_gopa_gym.md](BI/readme_integrasi_bi_gopa_gym.md).

## Deploy

| Bagian | Tempat |
|---|---|
| Frontend, backend, chatbot | VPS SumoPod di https://gopagym.my.id. Nginx menyajikan frontend, PM2 menjalankan backend dan chatbot. |
| Database | Supabase |
| Layanan analitik anggota | Render (https://gopagym-ml-analytics.onrender.com) |

Deploy ke VPS masih manual: setelah merge ke `main`, tarik perubahan di server lalu jalankan langkah di [docs/deployment.md](docs/deployment.md#updating). Layanan di Render versi gratis tidur saat lama tidak dipakai, jadi permintaan pertamanya bisa butuh lebih dari 20 detik.

## CI/CD

Pipeline ada di `.github/workflows/ci.yml` dan berjalan di GitHub Actions. Ada dua job: `verify` untuk frontend dan `verify-backend` untuk backend.

### Kapan berjalan

- `push` ke branch `main`
- `pull_request` (semua branch)
- manual lewat `workflow_dispatch` di tab Actions

Jika ada run baru untuk branch yang sama, run lama otomatis dibatalkan (`concurrency`).

### Job `verify` (ubuntu-latest, timeout 15 menit)

1. **Checkout** repo.
2. **Setup Node 20** dengan cache npm berdasarkan `frontend/package-lock.json`.
3. **`npm ci`** di `frontend/`.
4. **`npm run check:secrets`**: memindai file yang ter-track di git. Job gagal jika:
   - ada file `.env` (selain `*.example`) yang ter-track, atau
   - ada baris berbentuk `password=...`, `secret: "..."`, `token=...`, `api_key=...`, dan sejenisnya dengan nilai yang bukan placeholder.

   Nilai placeholder seperti `change-me`, `example`, `demo`, atau referensi `process.env` / `import.meta.env` diabaikan.

5. **`npm run build`** di `frontend/`.
6. **Upload artifact `dist`** (disimpan 7 hari).

### Job `verify-backend` (ubuntu-latest, timeout 10 menit)

1. **Checkout** repo.
2. **Setup Node 22** dengan cache npm berdasarkan `backend/package-lock.json`.
3. **`npm ci`** di `backend/`. Ini juga menjalankan `prisma generate`, yang tidak butuh koneksi database.
4. **`npm run lint`** di `backend/`.

### Yang belum ada

- Deploy belum otomatis. Hasil build hanya disimpan sebagai artifact di GitHub Actions, dan server di-update manual (lihat [Deploy](#deploy)).
- Belum ada test otomatis. API diuji dengan koleksi Postman di `backend/postman/`.
- Migrasi dan seed database tidak dijalankan di CI, karena butuh database Supabase.
- Chatbot, `members-analytics/`, dan `BI/` belum punya job CI. Chatbot masih dicek manual lewat `/health` dan `/chat`.

## Panduan git

### Nama branch

Gunakan awalan sesuai jenis perubahan, diikuti nama singkat dengan tanda hubung:

| Awalan | Untuk |
|---|---|
| `feat/` | fitur baru, contoh `feat/checkin-verifikasi` |
| `fix/` | perbaikan bug, contoh `fix/session-sessionstorage` |
| `docs/` | perubahan dokumentasi, contoh `docs/shift-recap-design` |
| `refactor/` | perubahan kode tanpa mengubah perilaku, contoh `refactor/hapus-owner` |

Jangan langsung bekerja di `main`.

### Format commit

Gunakan format [Conventional Commits](https://www.conventionalcommits.org/):

```
<jenis>(<area>): <ringkasan singkat>
```

Contoh dari riwayat repo:

- `feat(backend): import the backend dari repo muscle-memo`
- `docs(backend): perbarui kontrak API sesuai harga asli dan data member`
- `refactor: hapus peran owner dan halaman settings`

Area yang umum: `frontend`, `backend`, `chatbot`, `docs`. Jika perubahan butuh penjelasan, tambahkan baris kosong lalu isi detailnya.

### Langkah membuat pull request

1. Pastikan branch sudah terbarui dari `main`:

   ```bash
   git checkout main
   git pull
   git checkout -b feat/nama-fitur
   ```

2. Kerjakan perubahan, lalu commit:

   ```bash
   git add <file>
   git commit -m "feat(frontend): ringkasan perubahan"
   ```

3. Push branch:

   ```bash
   git push -u origin feat/nama-fitur
   ```

4. Buka pull request ke `main` lewat GitHub. Tautan muncul di output `git push`, atau buka tab **Pull requests** lalu klik **New pull request**.

5. Tunggu job `verify` dan `verify-backend` hijau sebelum merge.

6. Setelah merge, `main` diperbarui. Hapus branch lama jika sudah tidak dipakai.

### Hal yang perlu diperhatikan

- Jika halaman compare bilang "There isn't anything to compare", berarti branch tidak punya perubahan dibanding `main`. Commit dulu perubahan barunya.
- Jangan commit file `.env`, `dist/`, atau `node_modules/`.
- Sebelum commit, jalankan `npm run build` dan `npm run check:secrets` di `frontend/`, serta `npm run lint` di `backend/`, supaya tidak menunggu CI.
- Aktifkan hook pre-commit sekali per clone dengan `git config core.hooksPath .githooks`. Hook ini menjalankan `check:secrets` sebelum tiap commit.
