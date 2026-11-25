// Semua pengaturan dari file .env dikumpulkan di sini,
// jadi file lain tinggal memakai config.port, config.corsOrigins, dan seterusnya.
const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 3000,
  // CORS_ORIGIN boleh berisi lebih dari satu alamat, cukup dipisah dengan koma.
  // Contoh: http://localhost:5173,https://gopa-gym.vercel.app
  corsOrigins: (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
}

module.exports = config
