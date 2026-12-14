# Gopa Gym Backend

REST API backend for the Gopa Gym membership management and check-in application.
Part of the Asah 2026 Capstone Project (led by Dicoding, supported by GoTo), team A26-CS154.

## Tech Stack

- Node.js (>= 22)
- Express 5
- helmet (security headers) and cors
- bcryptjs and jsonwebtoken for login
- PostgreSQL on Supabase, accessed through Prisma ORM 7

## Environment Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env`, then adjust the values.

   | Variable | Description | Default |
   |---|---|---|
   | `PORT` | Port the server listens on | `3000` |
   | `NODE_ENV` | `development` or `production` | `development` |
   | `CORS_ORIGIN` | Frontend origins allowed to call the API, comma-separated. Leave empty in development to allow all origins | empty |
   | `DATABASE_URL` | Supabase pooled connection (port 6543), used by the app | required |
   | `DIRECT_URL` | Supabase direct connection (port 5432), used by migrations | required |
   | `SEED_ADMIN_PASSWORD` | Password for the dummy admin account (`admin@example.com`) created by the seed | required for seeding |
   | `JWT_SECRET` | Secret key that signs login tokens. Use a long random text | required |

   Both database URLs are in the Supabase dashboard under **Connect → ORMs → Prisma**. To make a `JWT_SECRET`, run `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

3. Apply the database migrations:

   ```bash
   npx prisma migrate deploy
   ```

   `npm install` already generates the Prisma Client. Run `npx prisma generate` again only after pulling a schema change.

## Running the App

```bash
# development mode (auto-restarts on file changes)
npm run dev

# normal mode
npm start
```

The server runs at `http://localhost:3000`. Verify it by calling `GET /api/v1/health`.

## Database

The schema lives in `prisma/schema.prisma` and follows the ERD in `../docs/erd.dbml`.

| Task | Command |
|---|---|
| Change the schema, then create and apply a migration | `npx prisma migrate dev --name <change-name>`, then `npx prisma generate` |
| Apply existing migrations (new clone, deployment) | `npx prisma migrate deploy` |
| Fill the database with dummy data (safe to run again) | `npx prisma db seed` |
| Browse the data in a local web UI | `npx prisma studio` |

The seed adds an admin account (`admin@example.com`), the gym's only package (monthly, Rp100.000), five sample members with active, expiring, expired, renewed and never-active memberships, and the cashier products: the daily visit, the gym's five supplements with their real prices, and water (its price is still a sample). The same prices also go into the old manual recap tables until those are dropped. It never contains real member data. Prices an admin has already changed are kept.

The `chat_logs` table from the ERD is not created yet. It will be added once the chatbot API contract is agreed.

## Project Structure

```
prisma/
├── schema.prisma             # Database models
└── migrations/               # SQL history of every schema change
prisma.config.js              # Prisma CLI settings (schema path, migration URL)
src/
├── app.js                    # Express app: middleware, routes, 404 handling
├── server.js                 # Starts the HTTP server
├── config.js                 # Reads environment variables in one place
├── db.js                     # The shared Prisma Client
├── errors.js                 # ClientError (400) and NotFoundError (404)
├── middlewares/
│   ├── auth.js               # Role check (admin, member); reading the login token comes later
│   ├── errorHandler.js       # Turns every error into a JSON response
│   └── validate.js           # Joi body validation with Indonesian messages
├── routes/
│   ├── index.js              # Routes under /api/v1
│   ├── auth.routes.js
│   ├── checkins.routes.js
│   ├── members.routes.js
│   ├── memberships.routes.js
│   ├── packages.routes.js
│   ├── pengaturanTarif.routes.js
│   ├── products.routes.js
│   ├── produkSuplemen.routes.js
│   ├── rekapShift.routes.js
│   ├── reports.routes.js
│   ├── sales.routes.js
│   └── transactions.routes.js
├── services/
│   └── membership.js         # Active, expired or none: one rule shared with check-in
└── utils/
    └── date.js               # Dates in WITA
```

New folders (such as `controllers/`) are added only when a feature needs them.

## API Response Format

All endpoints are prefixed with `/api/v1` and return JSON in one of three shapes:

```json
{ "status": "success", "message": "...", "data": { } }
```

```json
{ "status": "fail", "message": "Explanation of what the client sent wrong" }
```

```json
{ "status": "error", "message": "Terjadi kesalahan pada server" }
```

`fail` is used for client errors (4xx) and `error` for unexpected server errors (5xx).

## API Endpoints

The full contract with the frontend, including planned endpoints, is in [docs/api-contract.md](../docs/api-contract.md).

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/health` | Check that the server is running |
| POST | `/api/v1/auth/login` | Log in with `email` and `password`. Returns an access token valid for one day and the user |
| GET | `/api/v1/packages` | List all packages. Add `?active=true` to list only packages on sale |
| GET | `/api/v1/packages/:id` | Get one package |
| POST | `/api/v1/packages` | Create a package: `name`, `durationDays`, `price`, optional `description` |
| PUT | `/api/v1/packages/:id` | Update a package, same body as POST plus optional `isActive` |
| DELETE | `/api/v1/packages/:id` | Deactivate a package (kept for membership history) |
| GET | `/api/v1/members` | List members. `?search=` for name, code or phone, `?active=true` for active ones |
| GET | `/api/v1/members/:id` | Get one member with their membership status |
| POST | `/api/v1/members` | Add a member: `fullName`, `phone`, `address`, optional `gender`, `birthDate`, `joinedAt`, `photoUrl` |
| PUT | `/api/v1/members/:id` | Edit a member, plus optional `isActive` |
| DELETE | `/api/v1/members/:id` | Deactivate a member (kept for payment and check-in history) |
| POST | `/api/v1/memberships` | Activate or renew a membership, saved with its payment. A start date before today marks old data from the paper log |
| POST | `/api/v1/memberships/:id/void` | Void the member's latest period with a `reason`. The period is kept and marked as voided |
| GET | `/api/v1/members/:id/memberships` | Membership history of a member, newest first |
| GET | `/api/v1/members/:id/membership-status` | `active`, `expired` or `none`, used before check-in |
| POST | `/api/v1/checkins/lookup` | Find a member by `qrValue` or `memberId` and say whether they can check in. Saves nothing |
| POST | `/api/v1/checkins` | Save a check-in, at most once a day per member |
| GET | `/api/v1/checkins` | Check-ins of one day, `?date=YYYY-MM-DD`, default today |
| GET | `/api/v1/members/:id/checkins` | Check-in history of a member, newest first |
| DELETE | `/api/v1/checkins/:id` | Remove a check-in saved by mistake |
| GET | `/api/v1/products` | List all products. Add `?active=true` to list only products on sale |
| GET | `/api/v1/products/:id` | Get one product |
| POST | `/api/v1/products` | Create a product: `name`, `kind` (`visit` or `goods`), `price`, optional `unit` |
| PUT | `/api/v1/products/:id` | Update a product, same body as POST plus optional `isActive` |
| DELETE | `/api/v1/products/:id` | Deactivate a product (kept for sales history) |
| POST | `/api/v1/sales` | Record a cashier sale: `items` (`productId`, `quantity`), `method`, optional `note`. Prices are copied from the products |
| POST | `/api/v1/sales/:id/void` | Void a sale with a `reason`. The sale is kept and marked as voided |
| GET | `/api/v1/transactions` | Membership payments and sales of one day, newest first. Old data from the paper log has `isBackfill: true`. `?date=YYYY-MM-DD`, default today |
| GET | `/api/v1/reports/daily` | Recap of one day: daily visitors, new members and renewals, goods sold, and money per payment method and per admin. Voided rows and old data from the paper log are not counted. `?date=YYYY-MM-DD`, default today |
| GET | `/api/v1/reports/monthly` | Recap of one month in the same shape as the daily recap, plus one row per day up to today. `?month=YYYY-MM`, default this month |
| GET | `/api/v1/reports/yearly` | Recap of one year in the same shape as the daily recap, plus one row per month up to this month. `?year=YYYY`, default this year |

The other `/api/v1` endpoints are not protected yet: login works, but no endpoint requires its token yet.

### Shift recap

These follow the shift recap specification, so their paths have no `/v1` and their fields use the specification's names.

| Method | Path | Description |
|---|---|---|
| GET | `/api/pengaturan-tarif` | Current daily visit price, water price and active supplements |
| PUT | `/api/pengaturan-tarif/:kode_item` | Owner only. Change `harga_aktif` of `tarif_visit_harian` or `harga_air_mineral` |
| GET | `/api/produk-suplemen` | All supplements, including inactive ones |
| POST | `/api/produk-suplemen` | Owner only. Add a supplement: `nama_produk`, `harga_satuan` |
| PUT | `/api/produk-suplemen/:id` | Owner only. Update a supplement, plus optional `is_active` |
| POST | `/api/rekap-shift` | Save an end-of-shift recap. Prices come from the database and are copied into the recap |

Owner-only endpoints always return `401` for now, since no endpoint reads the login token yet.

## Testing with Postman

Import `postman/gopa-gym.postman_collection.json` into Postman. The collection has its own `apiHost` variable (`http://localhost:3000`), so no environment is needed. Every request has a test that checks the expected status code.

The success requests create real rows (a package named `Tes Paket` and a shift recap), so remove them from the database after testing.

## Linting

```bash
npm run lint
```
