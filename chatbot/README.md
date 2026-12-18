# Chatbot Gopa Gym

![Python](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white)
![IndoBERT](https://img.shields.io/badge/Classifier-IndoBERT%20fine--tuned-FFD21E?logo=huggingface&logoColor=black)
![Gemini](https://img.shields.io/badge/Generation-Google%20Gemini-4285F4?logo=google&logoColor=white)

Asisten virtual untuk layanan keanggotaan dan kebugaran Gopa Gym. Satu pesan = satu intent:

```
teks user → guardrail medis → klasifikasi intent (IndoBERT) → routing
            → template statis | knowledge base + Gemini | slot filling rekomendasi
```

**Dua entry point, logika sama:**

| File | Peran | Sumber model intent |
|---|---|---|
| [`chatbot_api.py`](./chatbot_api.py) | HTTP API (FastAPI), dipakai frontend. **Self-contained**, tanpa `import chatbot` | unduh dari Hugging Face (`CHATBOT_MODEL_NAME`) |
| [`chatbot.py`](./chatbot.py) | CLI interaktif untuk uji coba lokal | folder lokal `models/Transformers/indobert_intent/` |

## Daftar Isi

- [Menjalankan](#menjalankan)
- [Konfigurasi](#konfigurasi)
- [Alur jawaban](#alur-jawaban-route_chat)
- [Model intent dan training](#model-intent-dan-training)
  - [Pemilihan model final: uji banding pada test set](#pemilihan-model-final-uji-banding-pada-test-set)
- [Knowledge base](#knowledge-base)
- [API reference](#api-reference)
- [Integrasi frontend](#integrasi-frontend)
- [Troubleshooting](#troubleshooting)
- [Uji penolakan pertanyaan di luar konteks](#uji-penolakan-pertanyaan-di-luar-konteks)
- [Pitfall data](#pitfall-data)
- [Checklist AI](#checklist-ai)
- [Struktur folder](#struktur-folder)

## Menjalankan

> [!NOTE]
> Butuh Python 3.11. Di mesin lokal, pakai conda env `ml-dl` (bukan system Python) sesuai `AGENTS.md` root.

**API (dipakai frontend):**

```bash
pip install -r requirements.txt
uvicorn chatbot_api:app --host 0.0.0.0 --port 8000 --reload
# docs interaktif: http://127.0.0.1:8000/docs
```

**CLI (uji coba logika di lokal):**

```bash
python chatbot.py
```

Ketik pesan → lihat intent + confidence + jawaban. Ketik `exit` untuk keluar. CLI memuat
model dari `models/Transformers/indobert_intent/` — folder ini **besar (±5,7 GB) dan
di-gitignore**. Kalau kosong, hasilkan dengan `intent.ipynb` dari atas ke bawah.

## Konfigurasi

File `.env` di folder ini (tidak ikut commit) untuk pemakaian lokal; di server set sebagai
environment variable layanan.

| Variabel | Wajib | Dipakai di | Keterangan |
|---|---|---|---|
| `GEMINI_API_KEY` | salah satu | CLI + API | API key utama Google AI Studio |
| `BACKUP_GEMINI_API_KEY` | tidak | CLI + API | Dicoba otomatis jika key utama gagal |
| `GEMINI_MODEL_ID` | tidak | CLI + API | Default `gemini-3.5-flash-lite` |
| `CHATBOT_MODEL_NAME` | tidak | API | Repo HF atau path lokal model intent. Default `kabomba/gopa-gym-indobert-intent` |
| `HF_TOKEN` | ya (repo private) | API | Token Hugging Face read; dipakai saat mengunduh model |
| `CHATBOT_CORS_ORIGINS` | tidak | API | Daftar origin dipisah koma. Default `*` |

Untuk intent yang membutuhkan Gemini, service mencoba `GEMINI_API_KEY` terlebih dahulu,
lalu `BACKUP_GEMINI_API_KEY` jika request gagal. Jika tidak ada key atau keduanya gagal,
API mengembalikan HTTP `503` dengan `detail` yang aman ditampilkan ke pengguna; frontend
sebaiknya menampilkan pesan tersebut dan menyediakan opsi coba lagi. CLI menampilkan error
yang sama tanpa membocorkan key.

> [!WARNING]
> `CHATBOT_MODEL_NAME` **jangan** diisi path relatif saat deploy (`models/...` tidak ada
> di container — lihat `.dockerignore`). Isi repo HF, atau kosongkan untuk memakai default.
> Path relatif hanya untuk lingkungan lokal yang punya folder `models/`.

## Alur jawaban (`route_chat`)

1. **Sesi rekomendasi aktif** → isi slot berikutnya (lihat Slot filling).
2. **Guardrail medis** — regex `MEDICALLY_SENSITIVE` (`jantung`, `pasca operasi`,
   `kanker`, `diabetes`, `stroke`, `epilepsi`, dst.) → jawaban template anjuran konsultasi
   dokter. Gemini **tidak** dipanggil, confidence dipaksa `1.0`.
3. **Prediksi intent + confidence** dari IndoBERT (`softmax` → `argmax`).
4. `confidence < 0.5` → jawaban default berisi pilihan topik.
5. Intent `sapaan` / `di_luar_topik` / `keluhan` → template statis.
6. Intent `minta_rekomendasi` → mulai slot filling.
7. Intent knowledge base (`cek_membership`, `daftar_member`, `info_fasilitas`,
   `info_harga_paket`, `info_lokasi_jam_buka`, `info_member_wanita`, `info_suplemen`,
   `jam_ramai`, `perpanjang_member`, `tanya_diet_kesehatan`) → section KB dikirim ke
   Gemini dengan prompt terstruktur (lihat di bawah).
8. Intent lain → jawaban default.

Implementasi: `route_chat` mengembalikan dict `{intent, confidence, jawaban}`. State
percakapan **tidak** dibawa antar request kecuali lewat parameter `recommendation_state`
yang diisi API dari cache session di memori.

### Prompt Gemini (template + few-shot)

`GEMINI_PROMPT_TEMPLATE` di `chatbot_api.py` dan `chatbot.py` menyusun prompt Gemini
menjadi bagian tetap dan bagian dinamis:

- `<PERAN>` — peran: staf layanan pelanggan Gopa Gym, bukan asisten generik.
- `<ATURAN>` — jawab hanya dari konteks, gaya ramah-sopan-ringkas, panggil pengguna
  "Anda", teks polos tanpa markdown, langsung ke jawaban, maksimal 10 baris.
- `<CONTOH_GAYA_BAHASA>` — three-shot (jam buka, paket pelajar, program latihan) yang
  mengunci gaya bahasa usaha; contoh diambil dari fakta KB agar tidak menyimpang.
- `<INTENT>`, `<KONTEKS>`, `<PERTANYAAN_USER>` — bagian dinamis dari routing dan KB.

Template dipakai sama untuk semua intent yang memanggil Gemini, termasuk hasil akhir
slot filling rekomendasi.

### Slot filling `minta_rekomendasi`

Enam slot berurutan, tiap slot punya 3 variasi pertanyaan (`RECOMMENDATION_QUESTIONS`,
dipilih acak):

| Slot | Validasi |
|---|---|
| `tinggi_cm` | angka 100–250 |
| `berat_kg` | angka 30–300 |
| `usia` | angka 10–100 |
| `frekuensi_minggu` | angka 1–7 |
| `tujuan` | teks bebas |
| `cedera` | teks bebas |

Ketik `batal` / `cancel` / `keluar` untuk membatalkan. Jawaban di luar rentang tidak
mengisi slot, tapi mengulang pertanyaan. Setelah 6 slot lengkap, BMI dihitung di kode
(kategori: kurang / normal / kelebihan / obesitas), lalu data slot + konteks KB
`minta_rekomendasi` dikirim ke Gemini untuk menyusun program latihan; state sesi
dikosongkan.

## Model intent dan training

> [!TIP]
> Semua angka di bagian ini berasal dari output [intent.ipynb](./intent.ipynb) yang
> disimpan beserta outputnya. Notebook membandingkan baseline machine learning dengan
> IndoBERT, lalu menyimpan model baseline dan model hasil tuning.

**Masalah yang diselesaikan:** pesan chat pengguna Gopa Gym sangat bervariasi (sapaan,
tanya harga, keluhan, minta program latihan, pertanyaan di luar layanan) dan harus
dipetakan ke 14 alur jawaban yang berbeda. Klasifikasi kata kunci statis tidak
menjangkau parafrase, typo, atau campur bahasa, sehingga pesan salah dialurkan. Model
memecahkan ini dengan **memprediksi intent dari teks bebas**, lalu hasilnya menentukan
apakah pengguna mendapat respons template statis, jawaban dari knowledge base yang
dihasilkan Gemini, alur slot filling rekomendasi, atau penolakan halus pertanyaan di luar
topik.

Solusi: **IndoBERT fine-tuned**, base
[`indobenchmark/indobert-base-p1`](https://huggingface.co/indobenchmark/indobert-base-p1),
14 kelas intent, `max_length=128`. Label:

```
cek_membership, daftar_member, di_luar_topik, info_fasilitas, info_harga_paket,
info_lokasi_jam_buka, info_member_wanita, info_suplemen, jam_ramai, keluhan,
minta_rekomendasi, perpanjang_member, sapaan, tanya_diet_kesehatan
```

### Dataset dan sumber

Notebook menggabungkan tujuh file lokal di `data/intent/`:

- `Dataset Intent Chatbot Gopa Gym - 2100 Baris.xlsx`
- `Dataset Intent Chatbot Gopa Gym - Batch 4 - 2100 Baris.xlsx`
- `dataset_intent_dummy_variasi_typo-v2.xlsx`
- `gopa_gym_intent_dataset_batch6_2100.xlsx`
- `gopa_gym_intent_dataset_batch7_2100.csv`
- `gopa_gym_intent_dataset_batch8_2100.xlsx`
- `gopa_gym_intent_dataset_batch9_2100.xlsx`

`Dataset Intent Gopa Gym (14 Intent - Variasi & Typo).xlsx` dibaca notebook tetapi tidak
dimasukkan ke dataset gabungan, karena kurang bagus isinya. Seluruh dataset intent ini adalah dataset sintetis yang dibuat menggunakan AI/LLM; bukan kumpulan percakapan user nyata dan tidak diperbarui
secara otomatis. Kolom `sumber` tidak terisi untuk semua baris, tetapi asal data
keseluruhan tetap sintetis.

Dataset gabungan berjumlah 14.700 baris; setelah 295 duplikat kolom `teks` dibuang,
tersisa 14.405 baris dan 14 intent. Karena data sintetis, hasil evaluasi mengukur performa
pada contoh buatan tersebut dan belum tentu mencerminkan variasi atau distribusi
pertanyaan anggota gym di penggunaan nyata.

Sumber tambahan preprocessing: [kamus slang Bahasa Indonesia](https://github.com/nasalsabila/kamus-alay)
dan daftar stopword dari [library Sastrawi](https://github.com/har07/PySastrawi). Generasi
jawaban pada service memakai [Gemini API](https://ai.google.dev/gemini-api/docs). Tidak
ada dataset publik eksternal lain yang digabung ke data intent.

### Preprocessing dan pembagian data

Baseline TF-IDF: teks → lowercase → normalisasi slang → hapus stopword & emoji → rapikan
spasi. IndoBERT menggunakan teks asli tanpa preprocessing tersebut. Dataset dibagi secara
stratified: 80% train dan 20% test; 10% dari bagian train dipisahkan lagi untuk validasi.
Hasil pembagian: 10.371 train, 1.153 validasi, dan 2.881 test.

Jumlah contoh per intent setelah deduplikasi berkisar 1.016–1.043, sehingga kelas relatif
seimbang. Tidak dilakukan oversampling/undersampling; split stratified dipakai untuk
mempertahankan proporsi kelas.

### Perbandingan baseline pada holdout test

Semua baseline dievaluasi pada test set yang sama (2.881 baris). Macro F1 untuk model
scikit-learn dibulatkan dua desimal sesuai `classification_report` pada output notebook.

| Model | Accuracy | Macro F1 |
|---|---:|---:|
| **IndoBERT baseline** | **0.9872** | **0.99** |
| TF-IDF + LinearSVC | 0.9760 | 0.98 |
| TF-IDF + ComplementNB | 0.9393 | 0.94 |
| TF-IDF + MultinomialNB | 0.9271 | 0.93 |
| TF-IDF + Logistic Regression | 0.9209 | 0.92 |

IndoBERT baseline memperoleh hasil tertinggi. LinearSVC merupakan baseline klasik
terkuat. Model klasik menerima `clean_teks`, IndoBERT menerima teks asli.

### Hasil tuning IndoBERT

Tuning memilih konfigurasi berdasarkan Macro F1 pada validation set, bukan test set.
Empat kombinasi learning rate dan epoch:

| Learning rate | Epoch | Validation accuracy | Validation Macro F1 |
|---:|---:|---:|---:|
| `2e-5` | 3 | 0.9818 | 0.9818 |
| `2e-5` | 5 | **0.9827** | **0.9827** |
| `3e-5` | 3 | 0.9827 | 0.9826 |
| `3e-5` | 5 | 0.9801 | 0.9801 |

Konfigurasi terpilih: `learning_rate=2e-5`, 5 epoch, batch size 16, `eval_f1_macro`
sebagai metrik pemilihan checkpoint. Model final dilatih ulang dengan konfigurasi tersebut
dan disimpan ke `models/tuned/Transformers/indobert_intent/`.

### Pemilihan model final: uji banding pada test set

Setelah model final dilatih, keempat artefak IndoBERT dievaluasi pada **holdout test set
yang sama** (2.881 baris, split identik dengan notebook: `test_size=0.2`,
`random_state=42`, stratify) dengan accuracy dan Macro F1:

| Artefak | Accuracy | Macro F1 |
|---|---:|---:|
| **IndoBERT baseline** | **0.9872** | **0.9872** |
| `models/Transformers/indobert_intent` (dibaca CLI) | 0.9861 | 0.9862 |
| IndoBERT tuned | 0.9851 | 0.9851 |
| `models/tuned/indobert_intent_final/checkpoint-1947` | 0.9851 | 0.9851 |

> [!IMPORTANT]
> Tuning (lr `2e-5`, 5 epoch) justru **0,21 poin di bawah baseline** pada test set yang
> identik — angka validation 0.9827 tidak terbawa ke test. **Model final yang dipilih
> adalah baseline**, karena mengungguli semua kandidat pada test set. Uji banding ini dirilis di sel `## Uji Banding Artefak Model pada Holdout Test
> Set` notebook [intent.ipynb](./intent.ipynb) dan dapat diulang dengan
> `uji_eval_model.py` (cell mandiri: `python uji_eval_model.py`).

### Artefak model

Semua artefak ada di `models/` (**±5,7 GB, di-gitignore**):

| Artefak | Lokasi |
|---|---|
| IndoBERT baseline | `models/baseline/Transformers/indobert_intent/` |
| IndoBERT tuned | `models/tuned/Transformers/indobert_intent/` |
| Checkpoint final tuned | `models/tuned/indobert_intent_final/checkpoint-1947/` |
| Log/checkpoint tuning | `models/tuned/indobert_tuning/`, `models/indobert_checkpoints/` |
| Model yang dibaca CLI | `models/Transformers/indobert_intent/` |
| TF-IDF + LinearSVC / LogReg / MultinomialNB / ComplementNB (baseline) | `models/baseline/model_svc.pkl`, `model_logreg.pkl`, `model_mnb.pkl`, `model_cnb.pkl` |
| TF-IDF + LinearSVC / LogReg / MultinomialNB / ComplementNB (tuned) | `models/tuned/model_svc_tuned.pkl`, `model_logreg_tuned.pkl`, `model_multinominalnb_tuned.pkl`, `model_complementnb_tuned.pkl` |

> [!IMPORTANT]
> **Model final = baseline** (`models/baseline/Transformers/indobert_intent/`, 0.9872).
> Repo HF `kabomba/gopa-gym-indobert-intent` sudah berisi artefak baseline (commit
> `053cec4`, `model.safetensors` LFS sha256 `4388f5c8…` identik dengan lokal) — diverifikasi
> 2026-12-18. API mengunduh repo ini saat startup via `CHATBOT_MODEL_NAME` default; CLI
> membaca `models/Transformers/indobert_intent/` (0,9861). Kalau mau CLI juga pakai
> baseline, salin artefak baseline ke path tersebut atau arahkan ulang `MODEL_DIR` di
> `chatbot.py:27`.

## Knowledge base

[`gopa_gym_knowledge_base.md`](./gopa_gym_knowledge_base.md). Tiap section diawali header
`# Intent: <nama_intent>` (bentuk tanpa `#`, `Intent: <nama_intent>`, juga diterima) dan
berisi fakta/jawaban untuk intent tersebut — 14 section, cocok dengan label model.
`parse_knowledge_base()` memecahnya jadi mapping `intent → konteks` (backslash di nama
header dibuang). Kalau file tidak ditemukan, mapping kosong dan jawaban knowledge base
jatuh ke pesan "informasi belum tersedia".

## API reference

Base URL lokal: `http://localhost:8000`. Di production, gunakan URL service HTTPS.

### `GET /health`

Memeriksa apakah service aktif.

**Response `200 OK`:**

```json
{ "status": "ok" }
```

### `POST /chat`

Mengirim satu pesan ke chatbot. Gunakan `Content-Type: application/json`.

```json
{
  "message": "Apa saja fasilitas di Gopa Gym?",
  "session_id": "opsional-id-sesi"
}
```

| Field | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `message` | string | ya | Pesan pengguna; spasi di awal/akhir dihapus. Maksimum 500 karakter setelah di-trim. |
| `session_id` | string atau `null` | tidak | ID sesi dari response sebelumnya. Jika tidak diberikan atau `null`, server membuat ID baru. |

**Response `200 OK`:**

```json
{
  "session_id": "e3af20e07d0c4c6a9c8b7f5a2d1e4c30",
  "intent": "info_fasilitas",
  "confidence": 0.97,
  "jawaban": "..."
}
```

| Field | Tipe | Keterangan |
|---|---|---|
| `session_id` | string | ID yang harus dikirim kembali untuk melanjutkan sesi yang sama. |
| `intent` | string | Label intent hasil routing. Kosong (`""`) untuk input kosong atau terlalu panjang. |
| `confidence` | number | Confidence classifier; `0.0` untuk input kosong atau terlalu panjang. |
| `jawaban` | string | Jawaban atau pesan validasi chatbot. |

**Contoh request:**

```bash
curl -X POST http://localhost:8000/chat \
  -H 'Content-Type: application/json' \
  -d '{"message":"Apa saja fasilitas di Gopa Gym?"}'
```

**Status dan error:**

| HTTP status | Kondisi | Bentuk response |
|---|---|---|
| `200 OK` | Pesan berhasil diproses, atau pesan kosong/lebih dari 500 karakter | Objek response di atas. Input tidak valid pada level pesan diberi `intent: ""`, `confidence: 0.0`, dan penjelasan di `jawaban`. |
| `422 Unprocessable Entity` | JSON tidak valid atau field `message` hilang/bukan string | Format error validasi FastAPI (`detail`). |
| `503 Service Unavailable` | Gemini dibutuhkan tetapi key tidak dikonfigurasi atau semua key gagal | `{ "detail": "..." }`; frontend dapat menampilkan `detail` dan menawarkan coba lagi. |

Contoh `503`:

```json
{ "detail": "Layanan jawaban AI sedang tidak tersedia. Silakan coba lagi nanti." }
```

Error `503` dapat pula berisi pesan aman bahwa layanan belum dikonfigurasi. Jangan
mengasumsikan response error memiliki field `jawaban`; baca `detail` untuk response
non-`200`.

**Perilaku sesi dan integrasi:**

- Simpan `session_id` dari response dan kirim kembali pada setiap pesan dalam percakapan
  yang sama. Tanpa ID yang sama, slot filling rekomendasi akan dimulai sebagai sesi baru.
- Rekomendasi mengumpulkan enam slot secara bertahap. Pengguna dapat membatalkan dengan
  `batal`, `cancel`, atau `keluar`; jika Gemini gagal saat menghasilkan hasil akhir, state
  dipertahankan agar permintaan dapat dicoba lagi.
- Sesi disimpan **di memori proses**, TTL 30 menit, dibersihkan saat request masuk.
  Restart/redeploy atau menjalankan lebih dari satu replica dapat menghilangkan state;
  deployment saat ini sebaiknya satu replica.
- CORS memakai `CHATBOT_CORS_ORIGINS` (default `*`), mengizinkan method `GET` dan `POST`,
  serta header `Content-Type`. CORS berlaku untuk browser, bukan curl/Postman.
- Model intent dimuat sekali saat modul API diimpor/startup, bukan pada setiap request.
- Dokumentasi OpenAPI siap coba: Swagger UI di `/docs` (tombol **Try it out**), ReDoc di
  `/redoc`, spesifikasi mentah di `/openapi.json`. Field request/response punya deskripsi
  dan contoh, endpoint diberi tag `health`/`chat`, dan contoh error `503` ikut terdokumentasi.

## Integrasi frontend

Frontend memanggil API ini lewat `frontend/src/lib/chatbotApi.js` (alamat dari
`VITE_CHATBOT_URL`). Kalau variabel itu kosong, frontend memakai keyword matcher statis
di `frontend/src/lib/chatbot.js` sebagai fallback. Saat disambungkan ke service ini:
kirim `message` + `session_id` ke `POST /chat`, tampilkan `jawaban`, simpan `session_id`
per percakapan. Auth, penyimpanan session multi-worker (Redis), dan pemisahan kuota
Gemini belum dikerjakan.

## Troubleshooting

| Gejala | Sebab | Perbaikan |
|---|---|---|
| `OSError: Repo id must be in the form 'repo_name' or 'namespace/repo_name': 'models/...'` | `CHATBOT_MODEL_NAME` diisi path lokal yang tidak ada di container | hapus variabelnya (default repo HF) atau isi `kabomba/gopa-gym-indobert-intent` |
| `401` / `OSError` saat unduh model | repo HF private, `HF_TOKEN` kosong/invalid | set `HF_TOKEN` sebagai service variable |
| `RuntimeError: ... client has been closed` | `google-genai` versi baru | pastikan `google-genai==3.3.0` |
| `405 Method Not Allowed` | request `GET` ke `/chat`, atau URL `http://` saat reverse proxy me-redirect ke `https` (301) | pakai `POST` dan `https://` |
| `POST /chat` merespons `503` | kedua API key Gemini kosong, tidak valid, kehabisan kuota, atau layanan gagal | periksa `GEMINI_API_KEY` dan `BACKUP_GEMINI_API_KEY` di environment service; lihat log berdasarkan tipe error, lalu coba lagi |
| Slot filling tiap turn balik ke pertanyaan pertama | `session_id` tidak dikirim / berubah, atau proses restart | kirim `session_id` yang sama dari response sebelumnya |

## Uji penolakan pertanyaan di luar konteks

12 pertanyaan yang sama sekali di luar layanan Gopa Gym (Mobile Legends, crypto, masakan,
cuaca, fisika, pajak, otomotif, film, emas, pertanian, sepak bola, pemrograman) dikirim ke
`POST /chat` service lokal pada 2026-12-17. Model: `kabomba/gopa-gym-indobert-intent`
(HF), `CONFIDENCE_THRESHOLD` 0,5.

Hasil: **12/12** terdeteksi `di_luar_topik` (confidence 0,999) dan mendapat respons
templat penolakan yang sopan:

> *"Maaf, saya adalah asisten virtual khusus untuk Gopa Gym, jadi saya belum bisa
> membantu pertanyaan di luar topik kebugaran dan keanggotaan gym."*

| # | Pertanyaan | Intent | Confidence | Respons |
|---|---|---|---|---|
| 1 | "Hero tersakit buat Fanny di Mobile Legends sekarang apa?" | `di_luar_topik` | 0,999 | Ditolak sopan |
| 2 | "Berapa harga Bitcoin hari ini?" | `di_luar_topik` | 0,999 | Ditolak sopan |
| 3 | "Resep nasi goreng spesial yang enak gimana?" | `di_luar_topik` | 0,999 | Ditolak sopan |
| 4 | "Cuaca di Jakarta besok hujan atau enggak?" | `di_luar_topik` | 0,999 | Ditolak sopan |
| 5 | "Cara bikin aplikasi Android dari nol gimana?" | `di_luar_topik` | 0,999 | Ditolak sopan |
| 6 | "Siapa pemenang Piala Dunia 2022?" | `di_luar_topik` | 0,999 | Ditolak sopan |
| 7 | "Tolong jelaskan teori relativitas Einstein." | `di_luar_topik` | 0,999 | Ditolak sopan |
| 8 | "Cara lapor SPT pajak tahunan online gimana?" | `di_luar_topik` | 0,999 | Ditolak sopan |
| 9 | "Mobil listrik termurah di Indonesia apa?" | `di_luar_topik` | 0,999 | Ditolak sopan |
| 10 | "Rekomendasi film horor Indonesia yang seru dong." | `di_luar_topik` | 0,999 | Ditolak sopan |
| 11 | "Harga emas Antam hari ini berapa per gram?" | `di_luar_topik` | 0,999 | Ditolak sopan |
| 12 | "Bagaimana cara menanam cabai rawit di pot?" | `di_luar_topik` | 0,999 | Ditolak sopan |

Transkrip mentah (request + respons penuh): [`uji-luar-konteks.json`](./uji-luar-konteks.json).
Mengulang uji (conda env `ml-dl`):

```bash
uvicorn chatbot_api:app --host 127.0.0.1 --port 8000   # folder chatbot, .env terisi
python uji_luar_konteks.py
```

Penolakan ini bukan filter aturan — penandaan `di_luar_topik` datang dari classifier
intent. Confidence tinggi pada 12 contoh ini tidak menjamin pertanyaan *off-topic* yang
sangat mirip topik gym (mis. "gym di luar kota mana yang bagus?") pasti ditolak; ruang
lingkup model didefinisikan oleh data training.

## Pitfall data

- Dataset intent punya **duplikat antar file**; notebook membuang 295 baris `teks`
  duplikat sebelum split. Angka akurasi di atas belum tentu tercermin di trafik nyata.
- Beberapa cell **me-reload file** (`data/Preprocess/*.csv`) alih-alih memakai variabel
  di memori, jadi urutan eksekusi berpengaruh. Kalau hasil export terlihat janggal,
  jalankan notebook dari cell pertama, bukan per cell.
- `intent.ipynb` disimpan beserta output; rerun penuh mengubah ratusan baris
  (`execution_count` + progress bar). Commit hanya kalau ada perubahan source.

## Checklist AI

Status merujuk pada isi [intent.ipynb](./intent.ipynb) dan implementasi yang
didokumentasikan di README ini. `[~]` = baru terpenuhi sebagian atau perlu bukti/validasi
tambahan. Daftar mentah di [`checklist-AI.txt`](./checklist-AI.txt).

- [x] Menjelaskan masalah klasifikasi pertanyaan Gopa Gym dan tujuan routing intent.
- [x] Melatih classifier yang disesuaikan dengan dataset intent Gopa Gym (14 kelas,
  `intent.ipynb`).
- [x] Membangun model AI yang disesuaikan dengan keadaan data yang disediakan oleh tim
  Data Science. Bukti: (1) data Bahasa Indonesia informal → base IndoBERT
  [`indobenchmark/indobert-base-p1`](https://huggingface.co/indobenchmark/indobert-base-p1)
  ([README: Model intent dan training](#model-intent-dan-training)); (2) kelas relatif
  seimbang (1.016–1.043 baris/intent) → tanpa resampling, split stratified 80/20
  ([README: Preprocessing](#preprocessing-dan-pembagian-data)); (3) duplikat antar file
  dibuang 14.700 → 14.405 baris, terlihat di
  [`data/Preprocess/EDA_final_dataset.csv`](./data/Preprocess/EDA_final_dataset.csv)
  (14.405 baris); (4) variasi typo/slang → baseline TF-IDF dapat teks normalisasi
  slang/stopword, IndoBERT dapat teks asli
  ([`data/Preprocess/EDA_final_dataset_clean.csv`](./data/Preprocess/EDA_final_dataset_clean.csv));
  (5) IndoBERT dipilih setelah mengalahkan 4 baseline pada holdout test 2.881 baris
  ([README: Perbandingan baseline](#perbandingan-baseline-pada-holdout-test)); (6) model
  terpakai di service di `chatbot_api.py` (HF repo `kabomba/gopa-gym-indobert-intent`)
  dan `chatbot.py` (lokal `models/Transformers/indobert_intent/`).
- [x] Melakukan preprocessing untuk baseline TF-IDF dan menjelaskan bahwa IndoBERT
  memakai teks asli.
- [~] Mencantumkan sumber data dan model: file dataset lokal, base IndoBERT, kamus slang,
  Sastrawi, dan Gemini disebutkan. Namun kolom `sumber` pada dataset tidak terisi untuk
  semua baris, sehingga provenance per baris belum lengkap.
- [x] Menggunakan Gemini API untuk menghasilkan jawaban berbasis konteks di service
  chatbot (bukan sebagai classifier di notebook training).
- [x] Membandingkan beberapa model pada holdout test yang sama dan melaporkan metrik
  serta alasan memilih IndoBERT.
- [~] REST API FastAPI tersedia untuk integrasi, tetapi kolaborasi/kontrak kerja bersama
  tim Full-stack tidak dapat dibuktikan dari notebook.
- [x] Memeriksa distribusi 14 intent. Setelah deduplikasi jumlahnya berkisar 1.016–1.043
  per kelas, jadi tidak dilakukan resampling; pembagian data memakai stratifikasi.
- [x] Menyetel hyperparameter IndoBERT dan melaporkan hasil empat konfigurasi pada
  validation set. Konfigurasi terpilih (lr `2e-5`, 5 epoch) diuji ulang pada test set
  yang sama: 0.9851 / 0.9851, di bawah baseline, sehingga model final = baseline (lihat
  [Pemilihan model final](#pemilihan-model-final-uji-banding-pada-test-set)).
- [x] Mengevaluasi baseline pada test set terpisah (2.881 baris) dengan accuracy, Macro
  F1, dan classification report, serta membandingkan keempat artefak di split identik:
  baseline 0.9872, CLI 0.9861, tuned 0.9851
  ([uji_eval_model.py](./uji_eval_model.py), sel mandiri di `intent.ipynb`).
- [ ] Melatih model tambahan untuk klasifikasi sentimen positif/negatif.
- [ ] Membangun RAG dengan model embedding dan vector database. Knowledge base statis
  yang dikirim ke Gemini saat ini bukan RAG berbasis vector database.
- [x] Mengklasifikasikan 14 intent dan mengarahkan hasilnya ke template, knowledge
  base/Gemini, guardrail, atau alur rekomendasi.
- [x] Menggunakan prompt terstruktur yang membatasi jawaban Gemini pada konteks
  knowledge base. Prompt punya bagian `<PERAN>`, `<ATURAN>`, `<CONTOH_GAYA_BAHASA>`
  (three-shot dari data KB), slot dinamis `<INTENT>`/`<KONTEKS>`/`<PERTANYAAN_USER>`
  (`GEMINI_PROMPT_TEMPLATE` di `chatbot_api.py` dan `chatbot.py`).
- [x] Intent `di_luar_topik` dan respons penolakan sudah ada. Penolakan diuji dengan 12
  pertanyaan di luar konteks: 12/12 diklasifikasi `di_luar_topik` (confidence ≥ 0,999)
  dan ditolak dengan sopan (lihat [Uji penolakan](#uji-penolakan-pertanyaan-di-luar-konteks);
  transkrip mentah di `uji-luar-konteks.json`, dapat diulang dengan `uji_luar_konteks.py`).
- [~] Endpoint, request, response, dan perilaku input terdokumentasi; bukti bahwa kontrak
  API disepakati dengan tim Full-stack sebelum pengembangan tidak tersedia.
- [~] Input kosong/panjang ditangani. Kegagalan Gemini mencoba API key cadangan lalu
  memberi HTTP 503 agar FE dapat menampilkan pesan dan opsi coba lagi; tidak ada timeout
  khusus atau bukti pengujian skenario kuota/kegagalan live.
- [ ] Mengintegrasikan chatbot ke Telegram atau WhatsApp.
- [x] Menyediakan dokumentasi OpenAPI/Swagger FastAPI yang bisa dicoba langsung:
  Swagger UI `/docs` (Try it out), ReDoc `/redoc`, dan spesifikasi `/openapi.json`;
  field request/response berdeskripsi + contoh, endpoint bertag, contoh `503`
  terdokumentasi. Diverifikasi lokal: ketiganya merespons `200`.

## Struktur folder

```
chatbot_api.py                      # HTTP API (FastAPI), self-contained
chatbot.py                          # CLI + router, model dari models/
Procfile                            # Start command uvicorn untuk API (Railway)
intent.ipynb                        # Training IndoBERT + baseline TF-IDF
gopa_gym_knowledge_base.md          # Knowledge base 14 intent
requirements.txt                    # torch CPU, fastapi, uvicorn, google-genai 3.3.0
uji_luar_konteks.py                 # Skrip uji penolakan pertanyaan di luar konteks
uji-luar-konteks.json               # Transkrip mentah hasil uji (bukti)
uji_eval_model.py                   # Uji banding 4 artefak IndoBERT di test set identik
checklist-AI.txt                    # Daftar mentah checklist (tidak ikut commit)
data/intent/                        # Dataset intent lokal (7 xlsx + 1 csv)
data/Preprocess/                    # Hasil antara notebook (EDA + clean)
.env.example                        # Contoh variabel (aman ikut commit); aslinya .env
.env                                # Tidak ikut commit
models/                             # Artefak model (±5,7 GB), tidak ikut commit
├── Transformers/indobert_intent/   # Model yang dibaca CLI
├── baseline/                       # IndoBERT + 4 model TF-IDF (baseline)
├── tuned/                          # IndoBERT tuned + 4 model TF-IDF (tuned)
├── indobert_checkpoints/           # Checkpoint selama training
└── *.joblib                        # Duplikat pipeline TF-IDF SVC
```
