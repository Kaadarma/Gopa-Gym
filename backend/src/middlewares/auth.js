const { ClientError } = require('../errors')

// req.user nanti diisi middleware login (bagian Putu Eka). Selama belum ada, hasilnya selalu 401
const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) {
    throw new ClientError('Silakan login terlebih dahulu', 401)
  }
  if (!roles.includes(req.user.role)) {
    throw new ClientError('Anda tidak memiliki akses ke fitur ini', 403)
  }
  next()
}

module.exports = { requireRole }
