# API Contract (draft v0.3)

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

## Members (built)

**Member object**

```json
{
  "id": "uuid",
  "memberCode": "GPA-0001",
  "qrToken": "A360086B",
  "fullName": "Member Contoh 1",
  "phone": "081200000001",
  "address": "Desa Buitan, Manggis",
  "gender": "male",
  "birthDate": null,
  "photoUrl": null,
  "joinedAt": "2026-11-28",
  "isActive": true,
  "membershipStatus": "active",
  "membershipEndDate": "2026-12-27",
  "createdAt": "timestamp"
}
```

| Method | Path | Body | Success |
|---|---|---|---|
| GET | `/members` | | `200` `data.members[]`. `?search=` matches name, code or phone. `?active=true` hides deactivated members |
| GET | `/members/:id` | | `200` `data.member` |
| POST | `/members` | `fullName`, `phone`, `address`, `gender?`, `birthDate?`, `joinedAt?`, `photoUrl?` | `201` `data.member` |
| PUT | `/members/:id` | same as POST, plus `isActive?` | `200` `data.member` |
| DELETE | `/members/:id` | | `200`, deactivates the member |

Rules:

- `phone` and `address` are required (the gym's SOP). `phone` is 8 to 20 digits, spaces, `+` or `-`. `birthDate` and `joinedAt` are `YYYY-MM-DD`, `joinedAt` defaults to today.
- `memberCode` is made by the server: the next number after the highest code, for example `GPA-0006`.
- `qrToken` is made by the server and cannot be set. The member's QR holds `memberCode|qrToken`, for example `GPA-0001|A360086B`.
- `membershipStatus` is `active`, `expired` or `none`, taken from the member's latest period.
- DELETE never removes the row, because payments and check-ins still point to it. `PUT` with `isActive: true` brings the member back.
- `email` and `password` for the member's login account are ignored for now. They come with the login feature.

## Memberships (built)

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
  "staffId": "uuid",
  "startDate": "2026-12-01",
  "payment": { "method": "cash", "amount": 100000, "note": "" }
}
```

- The server decides the type. If the member is still active, it is a `renewal` and starts the day after the current `endDate`. Otherwise it is an `activation` that starts on `startDate` (default: today).
- `startDate` is optional and only used for activation. It may be in the past (old members from the paper log) but not after today.
- `staffId` is the admin or owner who records it. **Temporary:** it will be replaced by the logged-in user once login exists.
- `payment.method` is `cash`, `transfer` or `qris`. `payment.amount` is optional and defaults to the package price.
- Every activation or renewal creates exactly one payment, saved together.
- `201`, message `Membership berhasil diaktifkan` or `Membership berhasil diperpanjang`, `data.membership`.
- `404` for an unknown member or package. `400` for invalid input, an unknown staff member, or an inactive package (`Paket sudah tidak dijual`).

### History: `GET /members/:id/memberships`

`200` `data.memberships[]`, newest first.

### Status: `GET /members/:id/membership-status`

```json
{ "status": "active", "daysLeft": 19, "membership": {} }
```

`status` is `active`, `expired` or `none`. `membership` is the current period, or the last one when expired, or `null`. `daysLeft` counts to the last renewed period (`0` means today is the last day). Check-in uses the same rule on the server (`src/services/membership.js`).

Both member endpoints return `404` for an unknown or deleted member.

## Check-in (built)

Two steps, like the frontend: look up the member, the staff compares the face with the photo, then saves the check-in.

**Check-in object**

```json
{
  "id": "uuid",
  "checkinDate": "2026-12-08",
  "checkedInAt": "timestamp",
  "method": "qr",
  "member": { "id": "uuid", "memberCode": "GPA-0001", "fullName": "Nama Member" },
  "checkedInBy": { "id": "uuid", "name": "Admin" }
}
```

| Method | Path | Body | Success |
|---|---|---|---|
| POST | `/checkins/lookup` | `qrValue` or `memberId` | `200` `data { member, status, daysLeft, membership, lastCheckinAt, blocked }`. Saves nothing |
| POST | `/checkins` | `qrValue` or `memberId`, plus `staffId` | `201` `data.checkin` |
| GET | `/checkins?date=2026-12-08` | | `200` `data { date, checkins[] }`, newest first. `date` defaults to today |
| GET | `/members/:id/checkins` | | `200` `data.checkins[]`, newest first |
| DELETE | `/checkins/:id` | | `200`, removes a check-in saved by mistake |

Rules:

- Send exactly one of `qrValue` (scan, `method: "qr"`) or `memberId` (manual search, `method: "manual"`).
- `qrValue` must be `GPA-0001|token`, case does not matter. A code without a token is rejected, so a QR cannot be made from the code alone.
- Every successful check-in, QR or manual, gives the member a new `qrToken`. An old QR or a screenshot stops working, so the frontend must show the latest token from the API.
- `member` in the lookup has `id`, `memberCode`, `fullName` and `photoUrl`. `status`, `daysLeft` and `membership` are the same as `GET /members/:id/membership-status`.
- `blocked` is `null` when check-in is allowed, otherwise the reason: `Member belum punya membership`, `Membership sudah habis` or `Member sudah check-in hari ini`. `POST /checkins` returns `400` with the same message.
- `400` `QR tidak valid` without a token, `QR tidak dikenal` for an unknown code, `QR sudah tidak berlaku, minta member menampilkan QR terbaru` for an old token, `Member sudah dinonaktifkan` for a deactivated member. `404` for an unknown `memberId`.
- One check-in per member per day (WITA). There is no check-out.
- `staffId` is temporary, like in memberships, until login is built.

## Cashier and Shift Recap (planned)

Replaces the manual end-of-shift form. Every payment is saved when it happens, together with the user who recorded it, and the shift recap is calculated from those rows. Rules and reasons: [shift-recap-design.md](shift-recap-design.md).

> The manual form endpoints (`/api/rekap-shift`, `/api/pengaturan-tarif`, `/api/produk-suplemen`) still run until these endpoints are built. Do not build pages on them.

- The shift comes from the transaction time in WITA: shift 1 from 08:00 to before 17:00, shift 2 from 17:00 to before 21:00. Everything else is outside shift.
- The recorder comes from the login token (Auth, Putu Eka). Until login exists, `POST /sales` and both void endpoints take a temporary `staffId` in the body.
- "Staff" means the `admin` role. Phase 2 (stock) is built if there is time before the final deadline on 20 Dec.

| Phase | Method | Path | Who | Use |
|---|---|---|---|---|
| 1 | POST | `/sales` | staff, owner | Record a cashier sale: daily visitors, water or supplements, one or more items |
| 1 | POST | `/sales/:id/void` | staff, owner | Void a sale |
| 1 | POST | `/memberships/:id/void` | staff, owner | Void the member's latest activation or renewal |
| 1 | GET | `/transactions?date=2026-12-08` | staff, owner | Every payment of one day, one row each |
| 1 | GET | `/products` | staff, owner | Product list. Add `?active=true` for products on sale |
| 1 | POST, PUT, DELETE | `/products` | owner | Same as packages: add, edit or deactivate |
| 1 | GET | `/reports/shift?date=2026-12-08` | staff, owner | Recap of every shift in one day |
| 2 | POST | `/stock-movements` | owner | Record stock that arrived (`in`) or a shelf count (`count`) |
| 2 | GET | `/reports/stock` | owner | Current stock and the difference found at the last count, per product |

**Product object**

```json
{
  "id": "uuid",
  "name": "Tamu harian",
  "kind": "visit",
  "unit": "orang",
  "price": 10000,
  "isActive": true
}
```

`kind` is `visit` (daily visitors, no stock) or `goods` (supplements and water).

### Record a sale: `POST /sales`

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

- `quantity` is a whole number, at least 1. A product may appear once.
- Every product must be active. The server copies its price into the item and calculates `subtotal` and `total`.
- The server sets the time. There is no date or amount field.
- The sale and its items are saved in one transaction.
- `201` with `data.sale`. `400` for invalid input, an unknown product or an inactive product.

### Void: `POST /sales/:id/void`, `POST /memberships/:id/void`

Body `{ "reason": "Salah pilih produk" }`. `reason` is required.

- Staff can void only their own rows, and only during the same shift. The owner can void any row.
- For memberships, only the member's latest period can be voided, and its payment goes with it. A voided period no longer counts for status, check-in or the next renewal.
- Voided rows stay in the history and in `GET /transactions` with `voided` filled in, but no total counts them.
- `200` with the voided row. `403` when staff void someone else's row or a row from an earlier shift. `400` when the row is already voided or the membership is not the latest period.

### Transactions: `GET /transactions?date=2026-12-08`

Membership payments and sales of one day, newest first. Each row has `type` (`membership` or `sale`), `time`, `shift` (`1`, `2` or `null`), the sold items or the membership, `amount`, `method`, `recordedBy { id, name }` and `voided` (`null`, or `{ at, by, reason }`).

### Shift recap: `GET /reports/shift?date=2026-12-08`

The numbers are only an example.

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

Shift 2 has the same shape. So does `outsideShift`, which is `null` when nothing was recorded outside shift hours. Voided rows and backfilled payments are not counted. `cash` is the cash taken during that shift, to compare with the money handed over at shift change.

### Changes to memberships (planned)

- The recorder of an activation or renewal also comes from the login token.
- An activation with a `startDate` before today is old data from the paper log. Its payment gets `isBackfill: true` and `paidAt` becomes the start date, so the shift recap skips it.

## Other Endpoints (planned, owners to confirm)

| Area | Owner | Proposal |
|---|---|---|
| Auth | Putu Eka | `POST /auth/login` with `email`, `password` → `data.accessToken`, `data.user { id, name, role, memberId }` |
| Payments | Putu Eka | The transaction list is `GET /transactions` (see Cashier and Shift Recap). Payments are created through `POST /memberships` |
| Chatbot | Juana | Contract follows from the chatbot API |
| Analytics | Dwira, Jason | Contract follows from the Data Science API |

## Decisions Needed

The frontend currently differs from the backend on these points. Each has a recommendation; please confirm or answer in the team chat.

| # | Topic | Frontend now | Backend now | Recommendation |
|---|---|---|---|---|
| 1 | Login | email + password | username + password | **Use email.** The backend renames the column. |
| 2 | QR value | `code\|token`, token changes after every check-in | `code\|token`, token required | **Done.** Same as the frontend, except a code without a token is rejected. |
| 3 | Member code | `GPA-0001` | `GPA-0001` | **Done.** The backend uses `GPA-0001` too. |
| 4 | End date | `start + duration`, gives one extra day | last active day, inclusive | **Use the backend rule** and read dates from the API. |
| 5 | Payments | optional, standalone transactions, Debit method | one payment per period, no Debit | **One payment per period.** Daily visitors and products go through the cashier (`POST /sales`) instead of standalone transactions. Add Debit only if Gopa Gym accepts it. |
| 6 | Owner role | disabled | admin, owner, member | **Enable owner**, the Project Plan includes it. The cashier needs it for products, prices, stock and voiding any row. |
| 7 | Admin page access | editable per page | fixed per role | **Fixed per role for the MVP.** Editable access can come later. |
| 8 | Deleting | permanent | members and packages are deactivated | **Deactivate.** History and analytics need the old rows. |
| 9 | Field names | `name`, `code`, `start`, `end`, `joinDate` | `fullName`, `memberCode`, `startDate`, `endDate`, `joinedAt` | **Use the API names** from this document. |
