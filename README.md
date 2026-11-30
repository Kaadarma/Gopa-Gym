# Gopa Gym Backend

REST API backend for the Gopa Gym membership management and check-in application.
Part of the Asah 2026 Capstone Project (led by Dicoding, supported by GoTo), team A26-CS154.

## Tech Stack

- Node.js (>= 22)
- Express 5
- helmet (security headers) and cors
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
   | `SEED_ADMIN_PASSWORD` | Password for the dummy `admin` account created by the seed | required for seeding |

   Both database URLs are in the Supabase dashboard under **Connect → ORMs → Prisma**.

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

The schema lives in `prisma/schema.prisma` and follows the ERD in `docs/erd.dbml`.

| Task | Command |
|---|---|
| Change the schema, then create and apply a migration | `npx prisma migrate dev --name <change-name>` |
| Apply existing migrations (new clone, deployment) | `npx prisma migrate deploy` |
| Fill the database with dummy data (safe to run again) | `npx prisma db seed` |
| Browse the data in a local web UI | `npx prisma studio` |

The seed adds an `admin` account, two sample packages and five sample members with active, expiring, expired, renewed and never-active memberships. It never contains real member data.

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
│   └── errorHandler.js       # Turns every error into a JSON response
└── routes/
    └── index.js              # All routes, mounted under /api/v1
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

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/health` | Check that the server is running |
| GET | `/api/v1/packages` | List all packages. Add `?active=true` to list only packages on sale |
| GET | `/api/v1/packages/:id` | Get one package |
| POST | `/api/v1/packages` | Create a package: `name`, `durationDays`, `price`, optional `description` |
| PUT | `/api/v1/packages/:id` | Update a package, same body as POST plus optional `isActive` |
| DELETE | `/api/v1/packages/:id` | Deactivate a package (kept for membership history) |

The package endpoints are not protected yet. Admin and owner access will be added together with authentication.

## Linting

```bash
npm run lint
```
