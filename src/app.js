const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const config = require('./config')
const routes = require('./routes')
const { NotFoundError } = require('./errors')
const errorHandler = require('./middlewares/errorHandler')

const app = express()

// Kalau CORS_ORIGIN di .env kosong, semua alamat boleh memanggil API.
// Aman untuk development, tapi saat deploy wajib diisi alamat frontend.
const corsOrigin = config.corsOrigins.length > 0 ? config.corsOrigins : '*'

app.use(helmet()) // menambahkan header keamanan standar
app.use(cors({ origin: corsOrigin }))
app.use(express.json())

app.use('/api/v1', routes)

// Request yang tidak cocok dengan route mana pun akan berakhir di sini.
app.use((req, res, next) => {
  next(new NotFoundError('Endpoint tidak ditemukan'))
})
app.use(errorHandler)

module.exports = app
