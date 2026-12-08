const express = require('express')
const Joi = require('joi')
const prisma = require('../db')
const { NotFoundError } = require('../errors')
const { validateBody } = require('../middlewares/validate')
const { requireRole } = require('../middlewares/auth')

const router = express.Router()

const produkSchema = Joi.object({
  nama_produk: Joi.string().trim().max(100).required().label('Nama produk'),
  harga_satuan: Joi.number().integer().min(0).required().label('Harga satuan'),
  is_active: Joi.boolean().label('Status aktif'),
})

const findProdukOrThrow = async (rawId) => {
  const id = Number(rawId)
  const produk = Number.isInteger(id) ? await prisma.produkSuplemen.findUnique({ where: { id } }) : null
  if (!produk) {
    throw new NotFoundError('Produk tidak ditemukan')
  }
  return produk
}

// Termasuk yang nonaktif, buat panel owner
router.get('/', async (req, res) => {
  const produk = await prisma.produkSuplemen.findMany({ orderBy: [{ is_active: 'desc' }, { id: 'asc' }] })
  res.json({ status: 'success', data: { produk } })
})

router.post('/', requireRole('owner'), validateBody(produkSchema), async (req, res) => {
  const produk = await prisma.produkSuplemen.create({ data: req.body })
  res.status(201).json({ status: 'success', message: 'Produk berhasil ditambahkan', data: { produk } })
})

router.put('/:id', requireRole('owner'), validateBody(produkSchema), async (req, res) => {
  const { id } = await findProdukOrThrow(req.params.id)
  const produk = await prisma.produkSuplemen.update({ where: { id }, data: req.body })
  res.json({ status: 'success', message: 'Produk berhasil diperbarui', data: { produk } })
})

module.exports = router
