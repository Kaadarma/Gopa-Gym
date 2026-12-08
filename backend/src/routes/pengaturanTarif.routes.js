const express = require('express')
const Joi = require('joi')
const prisma = require('../db')
const { NotFoundError } = require('../errors')
const { validateBody } = require('../middlewares/validate')
const { requireRole } = require('../middlewares/auth')

const router = express.Router()

const hargaSchema = Joi.object({
  harga_aktif: Joi.number().integer().min(0).required().label('Harga'),
})

// Dipakai form rekap shift (info harga) dan panel owner
router.get('/', async (req, res) => {
  const [tarif, suplemen] = await Promise.all([
    prisma.pengaturanTarif.findMany(),
    prisma.produkSuplemen.findMany({
      where: { is_active: true },
      orderBy: { id: 'asc' },
      select: { id: true, nama_produk: true, harga_satuan: true },
    }),
  ])
  const hargaOf = (kode) => tarif.find((t) => t.kode_item === kode)?.harga_aktif ?? null

  res.json({
    status: 'success',
    tarif_visit_harian: hargaOf('tarif_visit_harian'),
    harga_air_mineral: hargaOf('harga_air_mineral'),
    suplemen,
  })
})

router.put('/:kode_item', requireRole('owner'), validateBody(hargaSchema), async (req, res) => {
  const where = { kode_item: req.params.kode_item }
  if (!(await prisma.pengaturanTarif.findUnique({ where }))) {
    throw new NotFoundError('Tarif tidak ditemukan')
  }

  const tarif = await prisma.pengaturanTarif.update({ where, data: { harga_aktif: req.body.harga_aktif } })
  res.json({ status: 'success', message: 'Tarif berhasil diperbarui', data: { tarif } })
})

module.exports = router
