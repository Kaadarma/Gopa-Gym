# API Contract (draft v0.2)

Shared contract between `backend/` and `frontend/` in the Gopa-Gym monorepo. Status: **waiting for review by the frontend**. Nothing marked *planned* is built yet, so it can still change.

## General Rules

| Topic | Rule |
|---|---|
| Base URL | `http://localhost:3000/api/v1` locally. Production URL follows after deployment. |
| Format | JSON in and out. Send `Content-Type: application/json`. |
| IDs | UUID strings, for example `"8f3c1d2e-..."`. Never numbers. |
| Dates | `YYYY-MM-DD` in WITA (Asia/Makassar), for example `"2026-12-19"`. |
| Timestamps | ISO 8601 in UTC, for example `"2026-11-30T13:05:00.000Z"`. |
| Money | Integer rupiah, for example `100000`. |
| Enums | Lowercase English values. The frontend maps them to labels: `activation` → Aktivasi, `renewal` → Perpanjangan, `cash` → Tunai. |
| Field names | camelCase, exactly as listed below. |
| Auth (planned) | `Authorization: Bearer <token>` on every endpoint except health and login. |

### Response shapes

```json
{ "status": "success", "message": "Paket berhasil ditambahkan", "data": { "package": {} } }
{ "status": "fail", "message": "Harga minimal 1" }
{ "status": "error", "message": "Terjadi kesalahan pada server" }
```
 
`message` is Indonesian and safe to show to staff as is. Status codes: `200` ok, `201` created, `400` invalid input, `401` not logged in, `403` no access, `404` not found, `500` server error.

### Membership dates

- `endDate` is the **last active day**, inclusive. A 30-day package starting `2026-12-01` ends `2026-12-30`.
- A member is active when `startDate <= today <= endDate` (today in WITA).
- The frontend shows `startDate` and `endDate` from the API and does not calculate them itself.

## Health (built)

`GET /health` → `200`

## Packages (built)

**Package object**

```json
{
  "id": "uuid",
  "name": "Bulanan",
  "durationDays": 30,
  "price": 100000,
  "description": "Data contoh",
  "isActive": true,
  "createdAt": "timestamp",
  "updatedAt": "timestamp"
}
```

| Method | Path | Body | Success |
|---|---|---|---|
| GET | `/packages` | | `200` `data.packages[]`. Add `?active=true` for packages on sale only |
| GET | `/packages/:id` | | `200` `data.package` |
| POST | `/packages` | `name`, `durationDays`, `price`, `description?` | `201` `data.package` |
| PUT | `/packages/:id` | same as POST, plus `isActive?` | `200` `data.package` |
| DELETE | `/packages/:id` | | `200`, sets `isActive: false` |

Rules: `name` up to 100 characters, `durationDays` 1 to 3650, `price` at least 1. Unknown or malformed `id` gives `404`. DELETE never removes the row, because old memberships still point to it.

## Memberships (planned, Bintang)

**Membership object**

```json
{
  "id": "uuid",
  "memberId": "uuid",
  "type": "activation",
  "startDate": "2026-12-01",
  "endDate": "2026-12-30",
  "price": 100000,
  "package": { "id": "uuid", "name": "Bulanan", "durationDays": 30 },
  "payment": { "id": "uuid", "amount": 100000, "method": "cash", "paidAt": "timestamp", "note": null },
  "createdAt": "timestamp"
}
```

### Activate or renew: `POST /memberships`

```json
{
  "memberId": "uuid",
  "packageId": "uuid",
  "startDate": "2026-12-01",
  "payment": { "method": "cash", "amount": 100000, "note": "" }
}
```

- The server decides the type. If the member is still active, it is a `renewal` and starts the day after the current `endDate`. Otherwise it is an `activation` that starts on `startDate` (default: today).
- `startDate` is optional and only used for activation.
- `payment.amount` is optional and defaults to the package price.
- Every activation or renewal creates exactly one payment, saved together.
- `201`, message `Membership berhasil diaktifkan` or `Membership berhasil diperpanjang`, `data.membership`.
- `404` for an unknown member or package, `400` for an inactive package (`Paket sudah tidak dijual`).

### History: `GET /members/:id/memberships`

`200` `data.memberships[]`, newest first.

### Status: `GET /members/:id/membership-status`

```json
{ "status": "active", "daysLeft": 19, "membership": {} }
```

`status` is `active`, `expired` or `none`. `membership` is the current period, or the last one when expired, or `null`. Check-in uses the same rule on the server.

## Shift Recap (built, follows the shift recap specification)

> This section will be replaced by the automatic recap in [shift-recap-design.md](shift-recap-design.md) once the team approves it (PR #6).

These endpoints copy the paths and field names of the shift recap specification exactly, so they use snake_case Indonesian names and no `/v1`. Shifts: shift 1 08:00 to 17:00, shift 2 17:00 to 21:00 (WITA).

### `GET /api/pengaturan-tarif`

```json
{
  "status": "success",
  "tarif_visit_harian": 10000,
  "harga_air_mineral": 5000,
  "suplemen": [{ "id": 4, "nama_produk": "Susu Protein", "harga_satuan": 10000 }]
}
```

Only active supplements are listed. The daily price and supplement prices are the gym's real prices, the water price is still a sample.

### `PUT /api/pengaturan-tarif/:kode_item` (owner only)

Body `{ "harga_aktif": 30000 }`. `kode_item` is `tarif_visit_harian` or `harga_air_mineral`. `401` without login, `403` for staff, `404` for an unknown code.

### `GET /api/produk-suplemen`, `POST /api/produk-suplemen`, `PUT /api/produk-suplemen/:id`

Body for POST and PUT: `nama_produk`, `harga_satuan`, optional `is_active`. Writing is owner only. Not part of the specification's contract, added because the owner has to set supplement prices.

### `POST /api/rekap-shift`

```json
{
  "role_petugas": "staff",
  "nama_petugas": "Staf A",
  "jml_visit_harian": 14,
  "jml_member_baru": 2,
  "jml_perpanjang_member": 3,
  "jml_air_terjual": 18,
  "suplemen_terjual": [{ "produk_id": 1, "qty_terjual": 4 }],
  "catatan": "Shift sore berjalan lancar"
}
```

- `nama_petugas` is required for `staff` and ignored for `owner`, which is saved as `Owner`.
- Every count must be a whole number, 0 or more. A product may appear once.
- The server reads the active prices, copies them into `tarif_visit_saat_itu`, `harga_air_saat_itu` and each item's `harga_saat_itu`, and calculates `total_pendapatan_shift` = visits × daily price + water × water price + supplement subtotals.
- The recap and its supplement rows are saved in one transaction.
- `201` with `data.rekap`, including `suplemen[]` with each product name. `400` for invalid input, an unknown product or an inactive product.

## Other Endpoints (planned, owners to confirm)

| Area | Owner | Proposal |
|---|---|---|
| Auth | Putu Eka | `POST /auth/login` with `email`, `password` → `data.accessToken`, `data.user { id, name, role, memberId }` |
| Members | Gung Bram | Member object: `id`, `memberCode`, `fullName`, `phone`, `address`, `email`, `gender`, `birthDate`, `photoUrl`, `joinedAt`, `createdAt`. `phone` and `address` are required (the gym's SOP), `birthDate` is optional |
| Check-in | Putu Eka | `POST /checkins` with `qrValue` → `201` or `400` with the reason (expired, already checked in today, unknown QR) |
| Payments | Putu Eka | `GET /payments` for the transaction list. Payments are created through `POST /memberships` |
| Chatbot | Juana | Contract follows from the chatbot API |
| Analytics | Dwira, Jason | Contract follows from the Data Science API |

## Decisions Needed

The frontend currently differs from the backend on these points. Each has a recommendation; please confirm or answer in the team chat.

| # | Topic | Frontend now | Backend now | Recommendation |
|---|---|---|---|---|
| 1 | Login | email + password | username + password | **Use email.** The backend renames the column. |
| 2 | QR value | `code\|token`, token changes after every check-in | member UUID | **Keep the frontend idea.** A screenshot of an old QR stops working. The backend adds a `qrToken` column. |
| 3 | Member code | `GPA-0001` | `GG-0001` | **Use `GPA-0001`.** Only the seed changes. |
| 4 | End date | `start + duration`, gives one extra day | last active day, inclusive | **Use the backend rule** and read dates from the API. |
| 5 | Payments | optional, standalone transactions, Debit method | one payment per period, no Debit | **One payment per period.** Add Debit only if Gopa Gym accepts it. |
| 6 | Owner role | disabled | admin, owner, member | **Enable owner**, the Project Plan includes it. |
| 7 | Admin page access | editable per page | fixed per role | **Fixed per role for the MVP.** Editable access can come later. |
| 8 | Deleting | permanent | members and packages are deactivated | **Deactivate.** History and analytics need the old rows. |
| 9 | Field names | `name`, `code`, `start`, `end`, `joinDate` | `fullName`, `memberCode`, `startDate`, `endDate`, `joinedAt` | **Use the API names** from this document. |
