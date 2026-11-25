const express = require('express')

// Daftar semua endpoint. Semuanya otomatis diawali /api/v1 (diatur di app.js).
// Kalau ada fitur baru, tinggal tambahkan di sini, contohnya:
// router.use('/packages', require('./packages.routes'))
const router = express.Router()

// Untuk mengecek apakah server hidup, termasuk setelah deploy.
router.get('/health', (req, res) => {
  res.json({ status: 'success', message: 'Gopa Gym API berjalan' })
})

module.exports = router
