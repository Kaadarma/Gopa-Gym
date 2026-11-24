# Gopa Gym Backend

REST API backend for the Gopa Gym membership management and check-in application.
Part of the Asah 2026 Capstone Project (led by Dicoding, supported by GoTo), team A26-CS154.

## Tech Stack

- Node.js (>= 22)
- Express 5

## Environment Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env`, then adjust the values.

## Running the App

```bash
# development mode (auto-restarts on file changes)
npm run dev

# normal mode
npm start
```

The server runs at `http://localhost:3000`. Verify it by calling `GET /api/v1/health`.

## Linting

```bash
npm run lint
```
