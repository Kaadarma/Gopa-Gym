# Gopa Gym Backend

Backend REST API untuk aplikasi pengelolaan membership dan check-in Gopa Gym.
Bagian dari Capstone Project Asah 2026 led by Dicoding supported by GoTo, tim A26-CS154.

## Tech Stack

- Node.js (>= 22)
- Express 5

## Setup Environment

1. Install dependency:

   ```bash
   npm install
   ```

2. Salin `.env.example` menjadi `.env`, lalu sesuaikan nilainya.

## Menjalankan Aplikasi

```bash
# mode development (auto-restart saat file berubah)
npm run dev

# mode biasa
npm start
```

Server berjalan di `http://localhost:3000`. Cek dengan membuka `GET /api/v1/health`.

## Lint

```bash
npm run lint
```
