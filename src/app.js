const express = require('express')

const app = express()

app.use(express.json())

app.get('/api/v1/health', (req, res) => {
  res.json({
    status: 'success',
    message: 'Gopa Gym API berjalan',
  })
})

// Route yang tidak terdaftar.
app.use((req, res) => {
  res.status(404).json({
    status: 'fail',
    message: 'Endpoint tidak ditemukan',
  })
})

// Body JSON tidak valid atau error lain yang tidak tertangani.
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      status: 'fail',
      message: 'Body JSON tidak valid',
    })
  }

  console.error(err)
  return res.status(500).json({
    status: 'error',
    message: 'Terjadi kesalahan pada server',
  })
})

module.exports = app
