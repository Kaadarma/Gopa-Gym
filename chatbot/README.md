# Chatbot Gopa Gym (CLI + API)

Layanan chat asisten virtual Gopa Gym. Jalur: teks user → klasifikasi intent (IndoBERT) →
routing → jawaban dari template / Gemini + knowledge base. Satu pesan = satu intent.

## Menjalankan (CLI)

Jalankan di conda env `ml-dl` (Python 3.11), dari folder `chatbot/`:

```bash
pip install -r requirements.txt
# isi .env dulu (tabel di bawah)
python chatbot.py
```

Model dan knowledge base harus ada dulu (lihat bagian berikutnya). CLI berjalan
interactive loop: ketik pesan, jawab, ketik `exit` untuk keluar.

## Konfigurasi

File `.env` di folder ini (tidak ikut commit):

| Variabel          | Wajib | Keterangan                                      |
|-------------------|-------|-------------------------------------------------|
| `GEMINI_API_KEY`  | ya    | API key Google AI Studio untuk generasi jawaban |
| `GEMINI_MODEL_ID` | tidak | Default `gemini-3.5-flash-lite`                 |

Tanpa `GEMINI_API_KEY`, intent knowledge base tetap diklasifikasi tapi jawabannya
diganti pesan "konfigurasi belum tersedia", bukan error.

## Model intent

Satu-satunya model inferensi: **IndoBERT fine-tuned** (base `indobenchmark/indobert-base-p1`),
14 kelas intent, `max_length=128`. Dimuat dari:

```
models/Transformers/indobert_intent/
```

Dihasilkan dengan menjalankan `intent.ipynb` dari atas ke bawah. Notebook menyimpan
model + tokenizer pakai `trainer.save_model()` / `tokenizer.save_pretrained()`.
Folder `models/` (~3,3 GB) tidak ikut commit; kalau kosong, hasilkan ulang lewat notebook.

Data latih: `data/intent/` (5 file `.xlsx` + 1 `.csv`). Notebook menggabungkan **5 file**
— 4 `.xlsx` + `gopa_gym_intent_dataset_batch7_2100.csv`; `Dataset Intent Gopa Gym
(14 Intent - Variasi & Typo).xlsx` tidak ikut. Duplikat `teks` dibuang (496 baris),
split 80/20 stratified (`random_state=42`), lalu 10% data latih disisihkan untuk validasi.

Hasil evaluasi test (2.041 baris):

| Model                  | Accuracy | Macro F1 |
|------------------------|----------|----------|
| IndoBERT (dipakai)     | 0.9868   | 0.9868   |
| TF-IDF + LinearSVC     | 0.9809   | 0.9809   |
| TF-IDF + ComplementNB  | 0.9530   | 0.9527   |
| TF-IDF + MultinomialNB | 0.9451   | 0.9448   |
| TF-IDF + LogisticReg   | 0.9402   | 0.9405   |

IndoBERT dipilih meski LinearSVC setara: IndoBERT memakai teks mentah, jadi ejaan,
typo, dan kapitalisasi tetap utuh. Baseline TF-IDF tidak dipakai `chatbot.py`; artefaknya
`models/intent_model_svc.joblib` hanya hasil notebook.

Fine-tune config (`intent.ipynb`): lr `2e-5`, batch `16`, 5 epoch,
`metric_for_best_model=eval_f1_macro`, `load_best_model_at_end=True`, seed 42.

## Knowledge base

`gopa_gym_knowledge_base.md`. Tiap section diawali header `# Intent: <nama_intent>`
dan berisi jawaban/fakta untuk intent tersebut. 14 section sesuai label model.
`chatbot.py` mem-parsenya jadi mapping `intent → konteks` (backslash di nama header dibuang).

## Alur jawaban (`route_chat`)

1. Sesi rekomendasi aktif → isi slot (lihat bawah).
2. Guardrail medis (`jantung`, `pasca operasi`, `kanker`, dst.) → template anjuran
   konsultasi dokter, Gemini tidak dipanggil.
3. Prediksi intent + confidence dari IndoBERT.
4. `confidence < 0.5` → jawaban default berisi pilihan topik.
5. Intent `sapaan` / `di_luar_topik` / `keluhan` → template statis.
6. Intent `minta_rekomendasi` → mulai slot filling.
7. Intent knowledge base (10 intent: `cek_membership`, `daftar_member`,
   `info_fasilitas`, `info_harga_paket`, `info_lokasi_jam_buka`, `info_member_wanita`,
   `info_suplemen`, `jam_ramai`, `perpanjang_member`, `tanya_diet_kesehatan`) →
   konteks section KB dikirim ke Gemini; jawab hanya dari konteks.
8. Intent lain → jawaban default.

Slot filling `minta_rekomendasi` — 6 slot berurutan: `tinggi_cm` (100–250),
`berat_kg` (30–300), `usia` (10–100), `frekuensi_minggu` (1–7), `tujuan` (bebas),
`cedera` (bebas). Ketik `batal` / `cancel` / `keluar` untuk membatalkan. Setelah
lengkap, BMI dihitung di kode, data + konteks KB `minta_rekomendasi` dikirim ke
Gemini untuk menyusun program latihan.

## API (FastAPI)

Butuh dependensi tambahan yang belum ada di `requirements.txt`:

```bash
pip install fastapi uvicorn
uvicorn chatbot_api:app --host 0.0.0.0 --port 8000 --reload
```

Endpoint:

```
GET  /health   -> {"status": "ok"}
POST /chat     -> {"session_id", "intent", "confidence", "jawaban"}
# docs interaktif: http://127.0.0.1:8000/docs
```

Payload: `{"message": "harga paket?", "session_id": "opsional"}`. `session_id`
dipakai untuk alur slot filling rekomendasi (disimpan di memori proses, TTL 30
menit); kirim yang sama di setiap turn. Batas pesan 500 karakter; kosong/kepanjangan
dibalas template, bukan error 4xx. CORS default semua origin, batasi lewat
`CHATBOT_CORS_ORIGINS` (dipisah koma).

## Integrasi frontend

Frontend masih pakai keyword matcher statis di `frontend/src/lib/chatbot.js`.
Saat disambungkan ke service ini: kirim `message` + `session_id` ke `POST /chat`,
tampilkan `jawaban`, simpan `session_id` per percakapan. Auth, penyimpanan session
multi-worker, dan deployment belum diputuskan.

## Pitfall data

- Dataset intent punya **duplikat antar file**; notebook membuang 496 baris `teks`
  duplikat sebelum split. Angka akurasi di atas belum tentu tercermin di trafik nyata.
- Beberapa cell **me-reload file** (`data/Preprocess/*.csv`) alih-alih memakai variabel
  di memori, jadi urutan eksekusi berpengaruh. Kalau hasil export terlihat janggal,
  jalankan notebook dari cell pertama, bukan per cell.
- `intent.ipynb` disimpan beserta output; rerun penuh mengubah ratusan baris
  (`execution_count` + progress bar). Commit hanya kalau ada perubahan source.

## Struktur folder

```
chatbot.py                          # CLI + router
chatbot_api.py                      # HTTP API (FastAPI), import `chatbot`
intent.ipynb                        # Training IndoBERT + baseline TF-IDF
rekomendasi_model.ipynb             # Training model rekomendasi (eksperimen; chatbot.py pakai Gemini)
gopa_gym_knowledge_base.md          # Knowledge base 14 intent
requirements.txt
data/intent/                        # Dataset intent (5 xlsx + 1 csv)
data/Preprocess/                    # Hasil antara notebook (EDA + clean)
data/rekomendasi/                   # Dataset rekomendasi (notebook)
.env                                # Tidak ikut commit
models/                             # Artefak model (~3,3 GB), tidak ikut commit
```
