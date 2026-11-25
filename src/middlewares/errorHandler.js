const { ClientError } = require('../errors')

// Pesan yang lebih jelas untuk error dari express.json(),
// misalnya saat body JSON salah ketik atau ukurannya terlalu besar.
const bodyParserMessages = {
  'entity.parse.failed': 'Body JSON tidak valid',
  'entity.too.large': 'Ukuran body terlalu besar',
}

// Semua error di aplikasi ujung-ujungnya lewat sini, supaya bentuk balasannya selalu sama.
// Parameter `next` memang tidak dipakai, tapi jangan dihapus:
// Express baru menganggap fungsi ini error handler kalau parameternya ada empat.
const errorHandler = (err, req, res, next) => {
  if (err instanceof ClientError) {
    return res.status(err.statusCode).json({ status: 'fail', message: err.message })
  }

  if (bodyParserMessages[err.type]) {
    return res.status(err.status).json({ status: 'fail', message: bodyParserMessages[err.type] })
  }

  // Kalau sampai di sini, berarti ada masalah yang tidak terduga (bug, database mati, dan sebagainya).
  // Detailnya cukup kita lihat di log server, klien tidak perlu tahu.
  console.error(err)
  return res.status(500).json({ status: 'error', message: 'Terjadi kesalahan pada server' })
}

module.exports = errorHandler
