const express = require('express')
const Joi = require('joi')
const prisma = require('../db')
const { ClientError } = require('../errors')
const { validateBody } = require('../middlewares/validate')
const { todayWita } = require('../utils/date')

const router = express.Router()

const jumlah = (label) => Joi.number().integer().min(0).required().label(label)

const rekapSchema = Joi.object({
  role_petugas: Joi.string().valid('owner', 'staff').required().label('Peran petugas'),
  // Wajib kalau staff, kalau owner diabaikan dan disimpan sebagai 'Owner'
  nama_petugas: Joi.when('role_petugas', {
    is: 'staff',
    then: Joi.string().trim().max(100).required().label('Nama petugas'),
    otherwise: Joi.any().strip(),
  }),
  jml_visit_harian: jumlah('Jumlah visit harian'),
  jml_member_baru: jumlah('Jumlah member baru'),
  jml_perpanjang_member: jumlah('Jumlah perpanjang member'),
  jml_air_terjual: jumlah('Jumlah air terjual'),
  suplemen_terjual: Joi.array()
    .items(Joi.object({
      produk_id: Joi.number().integer().min(1).required().label('ID produk'),
      qty_terjual: jumlah('Jumlah suplemen'),
    }))
    .unique('produk_id')
    .default([])
    .label('Suplemen terjual'),
  catatan: Joi.string().trim().max(500).allow('', null).label('Catatan'),
})

router.post('/', validateBody(rekapSchema), async (req, res) => {
  const body = req.body

  // Semua dalam satu transaksi biar rekap dan detail suplemen gak setengah tersimpan
  const rekap = await prisma.$transaction(async (tx) => {
    // Harga resmi diambil dari database pas submit, bukan dari frontend
    const tarif = await tx.pengaturanTarif.findMany()
    const hargaOf = (kode) => {
      const item = tarif.find((t) => t.kode_item === kode)
      if (!item) {
        throw new ClientError(`Tarif ${kode} belum diatur oleh owner`, 409)
      }
      return item.harga_aktif
    }
    const tarifVisit = hargaOf('tarif_visit_harian')
    const hargaAir = hargaOf('harga_air_mineral')

    const produkList = await tx.produkSuplemen.findMany({
      where: { id: { in: body.suplemen_terjual.map((s) => s.produk_id) } },
    })
    const detail = body.suplemen_terjual.map((s) => {
      const produk = produkList.find((p) => p.id === s.produk_id)
      if (!produk) {
        throw new ClientError(`Produk dengan id ${s.produk_id} tidak ditemukan`)
      }
      if (!produk.is_active) {
        throw new ClientError(`${produk.nama_produk} sudah tidak dijual`)
      }
      return {
        produk_id: produk.id,
        qty_terjual: s.qty_terjual,
        harga_saat_itu: produk.harga_satuan,
        subtotal: s.qty_terjual * produk.harga_satuan,
      }
    })

    const totalSuplemen = detail.reduce((sum, d) => sum + d.subtotal, 0)

    return tx.rekapShift.create({
      data: {
        tanggal_shift: todayWita(),
        role_petugas: body.role_petugas,
        nama_petugas: body.role_petugas === 'owner' ? 'Owner' : body.nama_petugas,
        jml_visit_harian: body.jml_visit_harian,
        tarif_visit_saat_itu: tarifVisit,
        jml_member_baru: body.jml_member_baru,
        jml_perpanjang_member: body.jml_perpanjang_member,
        jml_air_terjual: body.jml_air_terjual,
        harga_air_saat_itu: hargaAir,
        total_pendapatan_shift: body.jml_visit_harian * tarifVisit + body.jml_air_terjual * hargaAir + totalSuplemen,
        catatan: body.catatan || null,
        suplemen: { create: detail },
      },
      include: { suplemen: { include: { produk: { select: { nama_produk: true } } } } },
    })
  })

  res.status(201).json({ status: 'success', message: 'Rekap shift berhasil disimpan', data: { rekap } })
})

module.exports = router
