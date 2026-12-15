const express = require('express')
const { readToken } = require('../middlewares/auth')

// Endpoint di sini otomatis pakai /api/v1
const router = express.Router()

router.get('/health', (req, res) => {
  res.json({ status: 'success', message: 'Gopa Gym API berjalan' })
})

router.use('/auth', require('./auth.routes'))

// Dipasang setelah login biar token lama yang udah kedaluwarsa gak ngeblok login ulang
router.use(readToken)
router.use('/packages', require('./packages.routes'))
router.use('/members', require('./members.routes'))
router.use(require('./memberships.routes'))
router.use(require('./checkins.routes'))
router.use('/products', require('./products.routes'))
router.use('/sales', require('./sales.routes'))
router.use('/transactions', require('./transactions.routes'))
router.use('/reports', require('./reports.routes'))

module.exports = router
