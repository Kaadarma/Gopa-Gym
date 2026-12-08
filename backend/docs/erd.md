# ERD Gopa Gym (v0.2)

Diagram of the tables that exist in the database today. The full definition with notes is in [erd.dbml](erd.dbml), which can be pasted into [dbdiagram.io](https://dbdiagram.io).

## Membership

```mermaid
erDiagram
    USERS |o--o| MEMBERS : "login account"
    MEMBERS ||--o{ MEMBERSHIPS : "has periods"
    PACKAGES ||--o{ MEMBERSHIPS : "used in"
    MEMBERSHIPS ||--|| PAYMENTS : "paid by"
    MEMBERS ||--o{ CHECKINS : "checks in"
    USERS ||--o{ MEMBERSHIPS : "records"
    USERS ||--o{ PAYMENTS : "receives"
    USERS ||--o{ CHECKINS : "processes"

    USERS {
        uuid id PK
        varchar name
        varchar username UK
        varchar password_hash
        user_role role "admin, owner, member"
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }
    MEMBERS {
        uuid id PK "QR content"
        uuid user_id FK "null without login account"
        varchar member_code UK "GG-0001"
        varchar full_name
        varchar phone
        gender_type gender
        date birth_date "optional"
        text address "required"
        text photo_url
        date joined_at
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at "soft delete"
    }
    PACKAGES {
        uuid id PK
        varchar name
        int duration_days
        int price "rupiah"
        text description
        boolean is_active "false = no longer sold"
        timestamptz created_at
        timestamptz updated_at
    }
    MEMBERSHIPS {
        uuid id PK
        uuid member_id FK
        uuid package_id FK
        membership_type type "activation, renewal"
        date start_date
        date end_date "last active day"
        int price "price at that time"
        uuid created_by FK
        timestamptz created_at
    }
    PAYMENTS {
        uuid id PK
        uuid membership_id FK, UK
        int amount
        payment_method method "cash, transfer, qris"
        timestamptz paid_at
        uuid received_by FK
        text note
    }
    CHECKINS {
        uuid id PK
        uuid member_id FK
        date checkin_date "WITA, once per member per day"
        timestamptz checked_in_at
        checkin_method method "qr, manual"
        uuid checked_in_by FK
    }
```

## Shift Recap

Shift 1 runs 08:00 to 17:00 and shift 2 runs 17:00 to 21:00 (WITA). Prices are copied into each recap when it is saved.

```mermaid
erDiagram
    REKAP_SHIFT ||--o{ REKAP_SHIFT_SUPLEMEN : "details"
    PRODUK_SUPLEMEN ||--o{ REKAP_SHIFT_SUPLEMEN : "sold as"

    PENGATURAN_TARIF {
        serial id PK
        varchar kode_item UK "tarif_visit_harian, harga_air_mineral"
        varchar nama_item
        int harga_aktif "owner only"
        timestamptz updated_at
    }
    PRODUK_SUPLEMEN {
        serial id PK
        varchar nama_produk
        int harga_satuan
        boolean is_active
    }
    REKAP_SHIFT {
        uuid id PK
        date tanggal_shift "WITA"
        timestamptz waktu_submit
        varchar role_petugas "owner, staff"
        varchar nama_petugas "Owner for owner"
        int jml_visit_harian
        int tarif_visit_saat_itu "price snapshot"
        int jml_member_baru
        int jml_perpanjang_member
        int jml_air_terjual
        int harga_air_saat_itu "price snapshot"
        int total_pendapatan_shift
        text catatan
    }
    REKAP_SHIFT_SUPLEMEN {
        serial id PK
        uuid rekap_shift_id FK
        int produk_id FK
        int qty_terjual
        int harga_saat_itu "price snapshot"
        int subtotal
    }
```

## Not Built Yet

`chat_logs` (chatbot history) waits for the API contract with the Gen-AI side.
