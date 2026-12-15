const jwt = require('jsonwebtoken')
const config = require('../config')
const { ClientError } = require('../errors')

// Belum wajib: request tanpa token tetap lolos, biar frontend yang belum pakai login gak rusak
const readToken = (req, res, next) => {
  const header = req.headers.authorization
  if (!header) {
    return next()
  }

  const token = header.replace('Bearer ', '')
  try {
    req.user = jwt.verify(token, config.jwtSecret)
  } catch {
    throw new ClientError('Sesi login tidak valid, silakan login ulang', 401)
  }
  next()
}

// Kalau login pakai token, staffId di body diabaikan biar pencatatnya gak bisa dipalsuin
const getStaffId = (req) => {
  if (req.user) {
    return req.user.id
  }
  if (!req.body.staffId) {
    throw new ClientError('Staf wajib diisi')
  }
  return req.body.staffId
}

module.exports = { readToken, getStaffId }
