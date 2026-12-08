# Rekap Shift Otomatis (usulan v0.3)

Status: **usulan, menunggu review tim**. Belum ada yang dibuat.

## Kenapa Diubah

Rekap shift yang sekarang berupa form yang diisi staf sebelum pulang: jumlah tamu harian, member baru, dan produk terjual dihitung manual lalu diketik. Itu sama saja dengan cara gym sekarang, cuma pindah ke layar. Masukan dari Dwi: setiap transaksi dicatat saat terjadi beserta siapa yang mencatat, lalu rekapnya dibuat oleh sistem. Stok suplemen juga harus bisa dicocokkan dengan yang terjual.

## Cara Kerjanya

Setiap uang masuk disimpan saat itu juga, bersama staf yang sedang login:

| Kejadian | Disimpan di | Sudah ada? |
|---|---|---|
| Aktivasi atau perpanjangan member | `memberships` + `payments` (`received_by`) | sudah |
| Tamu harian bayar di depan | `daily_visits` | baru |
| Suplemen atau air terjual | `sales` + `sale_items` | baru |
| Stok datang, atau hitungan stok dikoreksi | `stock_movements` | baru |

Rekap shift kemudian **dihitung otomatis**, tidak diketik:

- Shift 1: 08.00 sampai 17.00 WITA. Shift 2: 17.00 sampai 21.00 WITA. Transaksi di luar jam itu masuk ke kelompok "di luar shift".
- Per shift dan per staf: jumlah tamu harian, member baru dan perpanjangan, produk terjual, serta total uang per metode bayar (tunai, transfer, QRIS). Total tunai adalah jumlah uang yang seharusnya ada di laci.
- Stok per produk: stok masuk, stok terjual, dan stok sekarang, supaya owner bisa mencocokkannya dengan hitungan fisik.

## Tabel

```mermaid
erDiagram
    USERS ||--o{ DAILY_VISITS : "mencatat"
    USERS ||--o{ SALES : "mencatat"
    USERS ||--o{ STOCK_MOVEMENTS : "mencatat"
    USERS ||--o{ PAYMENTS : "menerima"
    SALES ||--|{ SALE_ITEMS : "berisi"
    PRODUCTS ||--o{ SALE_ITEMS : "terjual sebagai"
    PRODUCTS ||--o{ STOCK_MOVEMENTS : "berpindah"

    DAILY_VISITS {
        uuid id PK
        int quantity "jumlah tamu yang bayar bareng, default 1"
        int price "harga per tamu saat itu"
        int total
        payment_method method
        timestamptz visited_at
        uuid recorded_by FK
        text note
    }
    SALES {
        uuid id PK
        int total
        payment_method method
        timestamptz sold_at
        uuid recorded_by FK
        text note
    }
    SALE_ITEMS {
        uuid id PK
        uuid sale_id FK
        uuid product_id FK
        int quantity
        int unit_price "harga saat itu"
        int subtotal
    }
    PRODUCTS {
        uuid id PK
        varchar name "Amino, Flimty, Air Mineral"
        varchar unit "biji, tablet, sachet, botol"
        int price
        int stock "stok sekarang"
        boolean is_active
    }
    STOCK_MOVEMENTS {
        uuid id PK
        uuid product_id FK
        stock_movement_type type "in, sale, adjustment"
        int quantity "positif masuk, negatif keluar"
        uuid sale_item_id FK "diisi kalau dari penjualan"
        uuid created_by FK
        timestamptz created_at
        text note
    }
    SETTINGS {
        varchar key PK "daily_visit_price"
        int value
        timestamptz updated_at
    }
    PAYMENTS {
        uuid id PK
        int amount
        payment_method method
        timestamptz paid_at
        uuid received_by FK
    }
```

Aturannya:

- Penjualan mengurangi `products.stock` dan menulis baris `sale` di `stock_movements` dalam satu transaksi database. Penjualan ditolak kalau stoknya tidak cukup.
- Harga disalin ke setiap baris (`price`, `unit_price`), jadi kalau harga diubah nanti, rekap yang lama tidak ikut berubah.
- Air mineral jadi produk biasa, sehingga punya stok juga.

## Yang Berubah di Backend Sekarang

| Sekarang | Nanti |
|---|---|
| `rekap_shift`, `rekap_shift_suplemen` (form manual) | dihapus, rekap dihitung otomatis |
| `produk_suplemen` | ganti nama jadi `products`, lima suplemen asli tetap ada |
| `pengaturan_tarif` | harga tamu harian pindah ke `settings`, air jadi produk |
| `POST /api/rekap-shift` | diganti endpoint di bawah |

Tidak ada data asli yang hilang, karena tabel rekap masih kosong.

## Endpoint (rencana)

"Staf" di bawah ini adalah role `admin` di tabel `users`.

| Method | Path | Siapa | Kegunaan |
|---|---|---|---|
| POST | `/api/v1/daily-visits` | staf, owner | Mencatat tamu harian yang bayar |
| POST | `/api/v1/sales` | staf, owner | Mencatat penjualan produk (satu atau beberapa item) |
| GET | `/api/v1/products` | staf, owner | Daftar produk dengan harga dan stok |
| POST, PUT | `/api/v1/products` | owner | Menambah atau mengubah produk |
| POST | `/api/v1/stock-movements` | owner | Stok masuk atau koreksi stok |
| PUT | `/api/v1/settings/daily-visit-price` | owner | Mengubah harga tamu harian |
| GET | `/api/v1/reports/shift?date=2026-12-08` | staf, owner | Rekap kedua shift dalam satu hari |
| GET | `/api/v1/reports/stock?from=...&to=...` | owner | Stok masuk, terjual, dan sekarang per produk |

Contoh `GET /api/v1/reports/shift?date=2026-12-08` (angkanya hanya contoh):

```json
{
  "date": "2026-12-08",
  "shifts": [
    {
      "shift": 1,
      "from": "08:00",
      "to": "17:00",
      "staff": [{ "id": "uuid", "name": "Staf A" }],
      "dailyVisits": { "visitors": 6, "total": 60000 },
      "memberships": { "new": 1, "renewals": 2, "total": 300000 },
      "products": [{ "name": "Amino", "quantity": 3, "total": 18000 }],
      "byMethod": { "cash": 330000, "transfer": 48000, "qris": 0 },
      "total": 378000
    }
  ]
}
```
