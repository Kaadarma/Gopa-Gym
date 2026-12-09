# ERD Gopa Gym (v0.3)

Diagram of the database tables. Tables and columns marked *planned* are not built yet. The full definition with notes is in [erd.dbml](erd.dbml), which can be pasted into [dbdiagram.io](https://dbdiagram.io).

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
        varchar member_code UK "GPA-0001"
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
        timestamptz voided_at "planned, set when voided"
        uuid voided_by FK "planned"
        text void_reason "planned"
    }
    PAYMENTS {
        uuid id PK
        uuid membership_id FK, UK
        int amount
        payment_method method "cash, transfer, qris"
        timestamptz paid_at
        uuid received_by FK
        text note
        boolean is_backfill "planned, old data from the paper log"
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

## Cashier and Shift Recap (planned)

The shift recap has no table of its own. It is calculated from `payments` and `sales`, grouped by shift and by the user who recorded each row. Shift 1 runs 08:00 to 17:00 and shift 2 runs 17:00 to 21:00 (WITA). Daily visitors are sold as the product "Tamu harian", which has no stock. `stock_movements` belongs to phase 2. The rules are in [shift-recap-design.md](shift-recap-design.md).

```mermaid
erDiagram
    USERS ||--o{ SALES : "records"
    USERS ||--o{ STOCK_MOVEMENTS : "records"
    SALES ||--|{ SALE_ITEMS : "contains"
    PRODUCTS ||--o{ SALE_ITEMS : "sold as"
    PRODUCTS ||--o{ STOCK_MOVEMENTS : "counted in"

    PRODUCTS {
        uuid id PK
        varchar name "Tamu harian, Amino, Air mineral"
        product_kind kind "visit, goods"
        varchar unit "orang, biji, tablet, sachet, botol"
        int price "rupiah, owner only"
        boolean is_active "false = no longer sold"
        timestamptz created_at
        timestamptz updated_at
    }
    SALES {
        uuid id PK
        int total "calculated by the server"
        payment_method method "cash, transfer, qris"
        timestamptz sold_at "set by the server"
        uuid recorded_by FK "from the login token"
        text note
        timestamptz voided_at "null unless voided"
        uuid voided_by FK
        text void_reason
    }
    SALE_ITEMS {
        uuid id PK
        uuid sale_id FK
        uuid product_id FK
        int quantity "at least 1"
        int unit_price "price snapshot"
        int subtotal
    }
    STOCK_MOVEMENTS {
        uuid id PK
        uuid product_id FK
        stock_movement_type type "in, count"
        int quantity "arrived, or counted on the shelf"
        int expected_quantity "count only: stock per the system"
        uuid created_by FK
        timestamptz created_at
        text note
    }
```

## Not Built Yet

- The cashier tables above and the columns marked *planned*.
- `chat_logs` (chatbot history) waits for the API contract with the Gen-AI side.

## Being Removed

`rekap_shift`, `rekap_shift_suplemen`, `pengaturan_tarif` and `produk_suplemen` come from the manual end-of-shift form. They are still in the database and are dropped once the cashier tables are built.
