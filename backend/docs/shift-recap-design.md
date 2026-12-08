# Rekap Shift Otomatis (desain v0.4)

Status: **acuan sementara**. Frontend dan backend memakai desain ini, dan dokumen ini diubah lagi kalau ada revisi dari tim. Belum ada yang dibuat.

## Cara Kerjanya

Setiap uang masuk dicatat saat itu juga, lengkap dengan akun yang mencatatnya:

| Kejadian | Disimpan di | Sudah ada? |
|---|---|---|
| Aktivasi atau perpanjangan member | `memberships` + `payments` (`received_by`) | sudah |
| Tamu harian bayar di depan | `sales` + `sale_items`, produk Tamu harian | baru |
| Suplemen atau air terjual | `sales` + `sale_items` | baru |
| Stok datang, atau barang di rak dihitung | `stock_movements` | baru, tahap 2 |

Tamu harian dicatat sebagai penjualan produk "Tamu harian" yang tidak punya stok. Jadi staf cukup memakai satu layar kasir untuk tamu harian, air, dan suplemen, dan owner mengatur harga tamu harian di tempat yang sama dengan harga produk lain.

Rekap shift **dihitung otomatis** dari catatan itu, tidak diketik:

- Shift ditentukan dari jam transaksi (WITA). Shift 1 mulai 08.00 sampai sebelum 17.00, shift 2 mulai 17.00 sampai sebelum 21.00. Transaksi sebelum 08.00 atau mulai 21.00 masuk kelompok di luar shift.
- Per shift dan per staf: jumlah tamu harian, member baru dan perpanjangan, produk terjual, dan total uang per metode bayar (tunai, transfer, QRIS).
- Total tunai per shift adalah uang tunai yang diterima selama shift itu, jadi bisa langsung dicocokkan dengan uang yang diserahkan saat ganti shift.
- Catatan yang dibatalkan dan pembayaran data lama dari buku tidak ikut dijumlah.

## Siapa yang Mencatat

- Server mengambil pencatat dari token login, bukan dari isi form. Form tidak punya kolom nama atau ID staf, karena kolom seperti itu bisa diisi nama siapa saja.
- Aturan yang sama berlaku untuk `POST /memberships`, yang sekarang masih menerima `staffId` dari body.
- Setiap staf punya akun sendiri. Kalau satu akun dipakai bersama, rekap per staf tidak ada artinya.
- Akun staf dibuat oleh owner. Selama halaman kelola akun belum ada, akun dibuat lewat skrip sekali jalan, dan nama serta password asli tidak disimpan di repo.
- Sebelum login (bagian Putu Eka) jadi, endpoint di sini sementara menerima `staffId` dari body seperti `POST /memberships`. Rekap per staf baru bisa dipercaya setelah login dipakai.

## Membatalkan Catatan yang Salah

- Penjualan, aktivasi, dan perpanjangan tidak bisa diedit atau dihapus. Kalau salah, batalkan lalu catat ulang.
- Alasan wajib diisi. Server menyimpan siapa yang membatalkan dan kapan.
- Staf hanya bisa membatalkan catatannya sendiri selama masih di shift yang sama. Owner bisa membatalkan catatan siapa saja. Jadi angka shift yang sudah diserahterimakan tidak bisa berubah tanpa owner.
- Untuk member, hanya periode terakhir yang bisa dibatalkan, dan pembayarannya ikut batal. Periode yang dibatalkan tidak dihitung saat cek status, check-in, dan perpanjangan berikutnya.
- Catatan yang dibatalkan tetap muncul di riwayat dan rekap dengan tanda batal, tapi tidak ikut dijumlah.

## Data Lama dari Buku

Member lama boleh dimasukkan dengan `startDate` sebelum hari ini. Uangnya sudah diterima sebelum aplikasi dipakai, jadi tidak boleh masuk rekap shift hari itu.

- Kalau aktivasi memakai `startDate` sebelum hari ini, pembayarannya ditandai `is_backfill = true` dan `paid_at` diisi tanggal mulai sebagai perkiraan tanggal bayar.
- Rekap shift tidak menghitung pembayaran `is_backfill`.

## Stok (tahap 2)

- Owner mencatat dua hal: stok datang (`in`) dan hasil hitung barang di rak (`count`).
- Stok sekarang adalah hitungan terakhir, ditambah stok datang sesudahnya, dikurangi jumlah terjual sesudahnya. Penjualan yang dibatalkan tidak dihitung.
- Saat owner mencatat hitungan, server juga menyimpan stok menurut sistem saat itu (`expected_quantity`), lalu laporan stok menampilkan selisihnya. Selisih minus berarti ada barang keluar yang tidak tercatat sebagai penjualan. Selisih plus biasanya berarti ada stok datang yang belum dicatat.
- Penjualan tidak ditolak walaupun stok menurut sistem habis. Barangnya bisa saja ada di rak karena stok datang belum dicatat, dan penjualan yang ditolak malah tidak masuk rekap. Stok yang minus ditandai di laporan stok.
- Hitungan pertama menjadi titik awal, jadi penjualan dari tahap 1 tidak perlu dicatat ulang.
- Produk Tamu harian tidak punya stok.

## Tabel

```mermaid
erDiagram
    USERS ||--o{ SALES : "mencatat"
    USERS ||--o{ MEMBERSHIPS : "mencatat"
    USERS ||--o{ PAYMENTS : "menerima"
    USERS ||--o{ STOCK_MOVEMENTS : "mencatat"
    MEMBERSHIPS ||--o| PAYMENTS : "dibayar lewat"
    SALES ||--|{ SALE_ITEMS : "berisi"
    PRODUCTS ||--o{ SALE_ITEMS : "terjual sebagai"
    PRODUCTS ||--o{ STOCK_MOVEMENTS : "dicatat di"

    PRODUCTS {
        uuid id PK
        varchar name "Tamu harian, Amino, Air mineral"
        product_kind kind "visit atau goods"
        varchar unit "orang, biji, tablet, sachet, botol"
        int price
        boolean is_active
    }
    SALES {
        uuid id PK
        int total
        payment_method method
        timestamptz sold_at "diisi server"
        uuid recorded_by FK
        text note
        timestamptz voided_at "kosong kalau tidak dibatalkan"
        uuid voided_by FK
        text void_reason
    }
    SALE_ITEMS {
        uuid id PK
        uuid sale_id FK
        uuid product_id FK
        int quantity
        int unit_price "harga saat itu"
        int subtotal
    }
    MEMBERSHIPS {
        uuid id PK
        uuid member_id FK
        uuid created_by FK
        timestamptz voided_at "baru"
        uuid voided_by FK "baru"
        text void_reason "baru"
    }
    PAYMENTS {
        uuid id PK
        uuid membership_id FK
        int amount
        payment_method method
        timestamptz paid_at
        uuid received_by FK
        boolean is_backfill "baru, true untuk data lama dari buku"
    }
    STOCK_MOVEMENTS {
        uuid id PK
        uuid product_id FK
        stock_movement_type type "in atau count"
        int quantity "jumlah datang, atau hasil hitung"
        int expected_quantity "khusus count: stok menurut sistem"
        uuid created_by FK
        timestamptz created_at
        text note
    }
```

Untuk `memberships` dan `payments`, yang ditampilkan hanya kolom baru dan kolom yang terkait.

Aturannya:

- Penjualan dan item-itemnya disimpan dalam satu transaksi database.
- Harga disalin ke setiap item (`unit_price`), jadi kalau harga diubah nanti, rekap yang lama tidak ikut berubah.
- Server mengisi waktu transaksi (`sold_at`, `paid_at`) dan menghitung `subtotal` serta `total` dari harga produk. Form kasir tidak punya kolom tanggal atau nominal.
- Produk tidak dihapus, hanya dinonaktifkan, karena penjualan lama masih menunjuk ke produk itu.

## Alur di Aplikasi

| Halaman | Siapa | Isi |
|---|---|---|
| Kasir | staf, owner | Pilih item (tamu harian, air, suplemen) dan jumlahnya, pilih metode bayar, lalu simpan. Menggantikan form "Transaksi baru" yang sekarang. |
| Membership | staf, owner | Aktivasi atau perpanjangan, pembayarannya tersimpan sekaligus. |
| Riwayat transaksi | staf, owner | Semua uang masuk dalam satu hari, satu per satu, dengan nama pencatat dan tombol Batalkan. |
| Rekap shift | staf, owner | Pilih tanggal, lalu lihat shift 1, shift 2, dan di luar shift, per staf. |
| Produk dan harga | owner | Tambah produk, ubah harga, nonaktifkan produk. |
| Stok (tahap 2) | owner | Catat stok datang dan hasil hitung, lalu lihat selisihnya. |

## Endpoint (rencana)

"Staf" di bawah ini adalah role `admin` di tabel `users`.

| Tahap | Method | Path | Siapa | Kegunaan |
|---|---|---|---|---|
| 1 | POST | `/api/v1/sales` | staf, owner | Mencatat penjualan dari kasir, satu atau beberapa item |
| 1 | POST | `/api/v1/sales/:id/void` | staf, owner | Membatalkan penjualan |
| 1 | POST | `/api/v1/memberships/:id/void` | staf, owner | Membatalkan aktivasi atau perpanjangan terakhir |
| 1 | GET | `/api/v1/transactions?date=2026-12-08` | staf, owner | Semua uang masuk dalam satu hari, satu per satu |
| 1 | GET | `/api/v1/products` | staf, owner | Daftar produk. Tambah `?active=true` untuk produk yang masih dijual |
| 1 | POST, PUT, DELETE | `/api/v1/products` | owner | Sama seperti paket: tambah, ubah, atau nonaktifkan produk |
| 1 | GET | `/api/v1/reports/shift?date=2026-12-08` | staf, owner | Rekap semua shift dalam satu hari |
| 2 | POST | `/api/v1/stock-movements` | owner | Mencatat stok datang atau hasil hitung |
| 2 | GET | `/api/v1/reports/stock` | owner | Stok sekarang dan selisih hitungan terakhir per produk |

Contoh body `POST /api/v1/sales`:

```json
{
  "items": [
    { "productId": "uuid", "quantity": 2 },
    { "productId": "uuid", "quantity": 1 }
  ],
  "method": "cash",
  "note": ""
}
```

- `quantity` bilangan bulat minimal 1, dan satu produk hanya boleh muncul sekali.
- Produk harus aktif. Harganya diambil dari produk saat itu.
- Kedua endpoint pembatalan menerima body `{ "reason": "Salah pilih produk" }`.

`GET /api/v1/transactions` mengembalikan penjualan dan pembayaran member, dari yang terbaru. Setiap baris berisi jenis (`sale` atau `membership`), waktu, shift, isi transaksi, jumlah uang, metode bayar, pencatat, dan data pembatalan kalau ada.

Contoh `GET /api/v1/reports/shift?date=2026-12-08` (angkanya hanya contoh):

```json
{
  "date": "2026-12-08",
  "shifts": [
    {
      "shift": 1,
      "from": "08:00",
      "to": "17:00",
      "dailyVisits": { "visitors": 6, "total": 60000 },
      "memberships": { "new": 1, "renewals": 2, "total": 300000 },
      "products": [{ "name": "Amino", "quantity": 3, "total": 18000 }],
      "byMethod": { "cash": 330000, "transfer": 48000, "qris": 0 },
      "byStaff": [
        { "id": "uuid", "name": "Staf A", "cash": 300000, "total": 300000 },
        { "id": "uuid", "name": "Staf B", "cash": 30000, "total": 78000 }
      ],
      "voided": { "count": 1, "total": 10000 },
      "total": 378000
    }
  ],
  "outsideShift": null
}
```

Shift 2 bentuknya sama. `outsideShift` juga sama bentuknya, dan bernilai `null` kalau tidak ada transaksi di luar jam shift.

## Yang Berubah di Backend Sekarang

| Sekarang | Nanti |
|---|---|
| `rekap_shift`, `rekap_shift_suplemen` (form manual) | dihapus, rekap dihitung otomatis |
| `produk_suplemen` dan `pengaturan_tarif` | diganti `products`, isinya lima suplemen asli, air mineral, dan tamu harian |
| `POST /api/rekap-shift`, `/api/pengaturan-tarif`, `/api/produk-suplemen` | dihapus, diganti endpoint di atas |
| `POST /memberships` menerima `staffId` dari body | pencatat diambil dari login |
| `payments.paid_at` selalu jam input | data lama dari buku memakai tanggal mulai dan ditandai `is_backfill` |
| aktivasi dan perpanjangan tidak bisa dibatalkan | `memberships` dapat kolom `voided_at`, `voided_by`, `void_reason` |

Tidak ada data asli yang hilang, karena tabel rekap masih kosong. `api-contract.md`, `erd.dbml`, dan `erd.md` sudah memakai desain ini. Tabel, kolom, dan endpoint yang belum dibuat ditandai sebagai rencana.

## Tahapan

- Tahap 1: pencatat dari login, kasir, pembatalan, riwayat transaksi, rekap shift, produk dan harga, serta data lama dari buku.
- Tahap 2, kalau tahap 1 sudah jalan dan waktunya masih cukup sebelum 20 Desember: stok datang, hitungan stok, dan laporan stok.

## Untuk Data Science

- Penjualan ada di `sales` dan `sale_items`, pembayaran member ada di `payments`. Setiap baris punya waktu (`sold_at`, `paid_at`) dan pencatatnya.
- Saring baris yang dibatalkan: `sales.voided_at`, dan untuk pembayaran member, `memberships.voided_at`. Pembayaran `is_backfill` memakai tanggal mulai sebagai perkiraan tanggal bayar.

## Perlu Diputuskan

1. Role owner perlu diaktifkan lagi di frontend. Role ini dihapus di PR #3, padahal usulan ini butuh owner untuk mengatur produk, harga, dan stok, serta membatalkan catatan siapa saja. Project Plan juga memuat role owner. Perlu disepakati dengan Gung Bram dan Dwi.
2. Daftar staf yang perlu akun. Tanyakan ke Bu Ayu.
3. Harga air mineral. Seed masih memakai harga contoh.
4. Apakah Gopa Gym menerima debit. Frontend punya metode Debit, backend belum.
5. Suplemen dan stok tidak ada di cakupan use case awal, jadi perlu persetujuan tim dan dicatat sebagai perubahan cakupan.
