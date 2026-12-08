const express = require('express')

// Semua endpoint, udah otomatis pakai /api/v1
const router = express.Router()

router.get('/health', (req, res) => {
  res.json({ status: 'success', message: 'Gopa Gym API berjalan' })
})

router.use('/packages', require('./packages.routes'))

module.exports = router
