# Chatbot Gopa Gym (CLI)

Layanan chat asisten virtual Gopa Gym. Jalur: teks user → klasifikasi intent (IndoBERT) →
routing → jawaban dari template / Gemini + knowledge base. Satu pesan = satu intent.

## Menjalankan

```bash
pip install -r requirements.txt

# Buat .env (lihat .env.example / tabel di bawah)
python chatbot.py
```

Model dan knowledge base harus ada dulu (lihat bagian berikutnya). CLI berjalan
interactive loop: ketik pesan, jawab, ketik `exit` untuk keluar.

## Konfigurasi

File `.env` di folder ini:

| Variabel          | Wajib | Keterangan                                    |
|-------------------|-------|-----------------------------------------------|
| `GEMINI_API_KEY`  | ya    | API key Google AI Studio untuk generasi jawaban |
| `GEMINI_MODEL_ID` | tidak | Default `gemini-3.5-flash-lite` saat ini       |

## Model intent

Satu-satunya model inferensi: **IndoBERT fine-tuned** (base `indobenchmark/indobert-base-p1`),
14 kelas intent, `max_length=128`. Dimuat dari:

```
models/Transformers/indobert_intent/
```

Dihasilkan dengan menjalankan notebook `intent.ipynb` dari awal sampai akhir. Notebook
menyimpan model + tokenizer ke folder di atas pakai `trainer.save_model()` / `tokenizer.save_pretrained()`.

Data latih: `data/intent/` (5 file `.xlsx` + 1 `.csv`). Notebook menggabungkan 5 file
(bukan 6 — `Dataset Intent Gopa Gym (14 Intent - Variasi & Typo).xlsx` tidak ikut),
membuang 496 baris duplikat → 10.205 baris, split 80/20 stratified (`random_state=42`).

Hasil evaluasi holdout (2.041 baris test):

| Model                  | Accuracy | Macro F1 |
|------------------------|----------|----------|
| IndoBERT (dipakai)     | 0.9868   | 0.9868   |
| TF-IDF + LinearSVC     | 0.9809   | 0.9809   |
| TF-IDF + ComplementNB  | 0.9530   | 0.9527   |
| TF-IDF + MultinomialNB | 0.9451   | 0.9448   |
| TF-IDF + LogisticReg   | 0.9402   | 0.9405   |

IndoBERT dipilih meski LinearSVC setara: IndoBERT memakai teks mentah, jadi ejaan,
typo, dan kapitalisasi tetap utuh. Data hasil merge masih banyak duplikat antar file,
angka di atas bukan jaminan di trafik nyata. Arsitektur final cuma IndoBERT — SVC hanya
baseline di notebook, tidak dipakai `chatbot.py`.

IndoBERT fine-tune config (`intent.ipynb`): lr `2e-5`, batch `16`, 5 epoch,
`metric_for_best_model=eval_f1_macro`, `load_best_model_at_end=True`, seed 42.

## Knowledge base

`gopa_gym_knowledge_base.md`. Tiap section diawali header `# Intent: <nama_intent>`
dan berisi jawaban/fakta untuk intent tersebut. 14 section sesuai label model.
`chatbot.py` mem-parsenya jadi mapping `intent → konteks`.

## Alur jawaban (`route_chat`)

1. Jika sesi rekomendasi aktif → isi slot (lihat bawah).
2. Prediksi intent + confidence dari IndoBERT.
3. `confidence < 0.5` → jawaban default berisi pilihan topik.
4. Intent `sapaan` / `di_luar_topik` / `keluhan` → template statis.
5. Intent `minta_rekomendasi` → mulai slot filling.
6. Intent knowledge base (11 intent: `cek_membership`, `daftar_member`,
   `info_fasilitas`, `info_harga_paket`, `info_lokasi_jam_buka`, `info_member_wanita`,
   `info_suplemen`, `jam_ramai`, `perpanjang_member`, `tanya_diet_kesehatan`) →
   konteks section KB dikirim ke Gemini, jawab hanya dari konteks.
7. Intent lain → jawaban default.

Slot filling `minta_rekomendasi` — 6 slot berurutan: `tinggi_cm` (100–250),
`berat_kg` (30–300), `usia` (10–100), `frekuensi_minggu` (1–7), `tujuan` (bebas),
`cedera` (bebas). Ketik `batal` / `cancel` / `keluar` untuk membatalkan. Setelah
lengkap, BMI dihitung di kode, data + konteks KB `minta_rekomendasi` dikirim ke
Gemini untuk menyusun program latihan.

## Roadmap API (untuk frontend)

Frontend saat ini (`frontend/src/lib/chatbot.js`) masih keyword matcher statis.
Saat chatbot ini dijadikan service, rencananya satu endpoint, mis. `POST /chat/message`:

1. Terima `message` (+ `session_id` untuk slot filling).
2. Validasi: kosong / terlalu panjang → balasan standar.
3. Guardrail: kata terlarang medis/diet ekstrem → template aman, arah ke pelatih.
4. Prediksi intent (logika `route_chat`) → `intent` + `confidence`.
5. `confidence < 0.5` → fallback menu tombol.
6. Route per intent (sama dengan alur CLI di atas).
7. Gemini hanya menulis ulang data dari KB; fallback template kalau kena limit.
8. Log tiap pesan: intent, confidence, jalur (bahan retraining).

Belum diputus: payload endpoint, auth, penyimpanan session, deployment.

## Struktur folder

```
chatbot.py                          # CLI + router (satu-satunya kode production)
intent.ipynb                        # Training IndoBERT + baseline TF-IDF
rekomendasi_model.ipynb             # Training model rekomendasi (eksperimen, chatbot.py pakai Gemini)
data/intent/                        # Dataset intent (5 xlsx + 1 csv)
data/Preprocess/                    # Hasil antara notebook (EDA + clean)
data/rekomendasi/                   # Dataset rekomendasi (notebook)
gopa_gym_knowledge_base.md          # Knowledge base 14 intent
requirements.txt
.env                                # Tidak ikut commit (lihat .gitignore)
models/                             # Artefak model, tidak ikut commit
```