const express = require('express')
const prisma = require('../db')

const router = express.Router()

// Snapshot analitik dan prediksi dari tim DS (tabel dashboard_analytics, baris id 1).
// Isinya nama member, jadi ini cuma buat admin (requireAdmin dipasang di routes/index.js)
router.get('/', async (req, res) => {
  const row = await prisma.dashboardAnalytics.findUnique({ where: { id: 1 } })

  // Belum ada baris atau payload masih {} berarti layanan ML belum pernah jalan, frontend nampilin keadaan kosong
  res.json({
    status: 'success',
    data: {
      payload: row ? row.payload : {},
      updatedAt: row ? row.updatedAt : null,
    },
  })
})

module.exports = router
