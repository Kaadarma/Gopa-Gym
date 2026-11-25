# Gopa Gym Backend

REST API backend for the Gopa Gym membership management and check-in application.
Part of the Asah 2026 Capstone Project (led by Dicoding, supported by GoTo), team A26-CS154.

## Tech Stack

- Node.js (>= 22)
- Express 5
- helmet (security headers) and cors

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

## Running the App

```bash
# development mode (auto-restarts on file changes)
npm run dev

# normal mode
npm start
```

The server runs at `http://localhost:3000`. Verify it by calling `GET /api/v1/health`.

## Project Structure

```
src/
├── app.js                    # Express app: middleware, routes, 404 handling
├── server.js                 # Starts the HTTP server
├── config.js                 # Reads environment variables in one place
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

## Linting

```bash
npm run lint
```
