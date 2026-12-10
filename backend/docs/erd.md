# ERD Gopa Gym (v0.3)

Diagram of the database tables. The full definition with notes is in [erd.dbml](erd.dbml), which can be pasted into [dbdiagram.io](https://dbdiagram.io).

Each box is a table. `PK` is the primary key, `FK` holds the `id` of the table after the arrow (`→ members`), and `UK` must be unique. A line marked `1` and `N` means one row on the `1` side has many rows on the `N` side. Gray italic columns are planned.

## Membership

![Membership tables](erd-membership.svg)

- `users.role` is `admin`, `owner` or `member`. `members.user_id` is null until the member has a login account.
- `members.qr_token` makes the QR `member_code|qr_token` and changes after every check-in. `deleted_at` marks a deactivated member.
- `memberships.end_date` is the last active day. `price` is the package price at that time.
- `payments` has one row per membership. `checkins` allows one row per member per day (WITA).

## Cashier and Shift Recap (planned)

The shift recap has no table of its own. It is calculated from `payments` and `sales`, grouped by shift and by the user who recorded each row. Shift 1 runs 08:00 to 17:00 and shift 2 runs 17:00 to 21:00 (WITA). Daily visitors are sold as the product "Tamu harian", which has no stock. `stock_movements` belongs to phase 2. The rules are in [shift-recap-design.md](shift-recap-design.md).

![Cashier tables](erd-cashier.svg)

- `products.kind` is `visit` or `goods`.
- `sales.total` and `sold_at` are set by the server. `sale_items.unit_price` keeps the price at the time of the sale.

## Not Built Yet

- The cashier tables above and the gray italic columns.
- `chat_logs` (chatbot history) waits for the API contract with the Gen-AI side.

## Being Removed

`rekap_shift`, `rekap_shift_suplemen`, `pengaturan_tarif` and `produk_suplemen` come from the manual end-of-shift form. They are still in the database and are dropped once the cashier tables are built.
