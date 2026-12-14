const express = require('express')
const prisma = require('../db')
const { ClientError } = require('../errors')
const { todayWita, addDays, toDateOnly } = require('../utils/date')

const router = express.Router()

const addMoney = (summary, staff, method, amount) => {
  if (method === 'cash') {
    summary.cash += amount
  } else if (method === 'transfer') {
    summary.transfer += amount
  } else {
    summary.qris += amount
  }

  let staffRow = summary.byStaff.find((row) => row.id === staff.id)
  if (!staffRow) {
    staffRow = { id: staff.id, name: staff.name, cash: 0, total: 0 }
    summary.byStaff.push(staffRow)
  }
  staffRow.total += amount
  // Tunai dipisah biar tiap admin bisa nyocokin uang di laci
  if (method === 'cash') {
    staffRow.cash += amount
  }
}

router.get('/daily', async (req, res) => {
  const { date } = req.query
  const day = date ? new Date(date) : todayWita()
  if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(day.getTime()))) {
    throw new ClientError('Tanggal harus berformat YYYY-MM-DD')
  }

  // Waktu di database UTC, jadi harinya dihitung dari jam 00.00 WITA
  const start = new Date(`${toDateOnly(day)}T00:00:00+08:00`)
  const end = addDays(start, 1)

  const payments = await prisma.payment.findMany({
    // Data lama dari buku udah dibayar sebelum aplikasi dipakai
    where: { paidAt: { gte: start, lt: end }, isBackfill: false },
    include: {
      receiver: { select: { id: true, name: true } },
      membership: { select: { type: true, voidedAt: true } },
    },
    orderBy: { paidAt: 'asc' },
  })

  const sales = await prisma.sale.findMany({
    where: { soldAt: { gte: start, lt: end } },
    include: {
      recorder: { select: { id: true, name: true } },
      items: { include: { product: { select: { name: true, kind: true } } } },
    },
    orderBy: { soldAt: 'asc' },
  })

  const summary = {
    visitors: 0,
    visitTotal: 0,
    newMembers: 0,
    renewals: 0,
    membershipTotal: 0,
    productTotal: 0,
    cash: 0,
    transfer: 0,
    qris: 0,
    voidedCount: 0,
    voidedTotal: 0,
    total: 0,
    products: [],
    byStaff: [],
  }

  for (const payment of payments) {
    // Pembayaran gak punya kolom batal sendiri, ikut periodenya
    if (payment.membership.voidedAt) {
      summary.voidedCount += 1
      summary.voidedTotal += payment.amount
    } else {
      if (payment.membership.type === 'activation') {
        summary.newMembers += 1
      } else {
        summary.renewals += 1
      }
      summary.membershipTotal += payment.amount
      addMoney(summary, payment.receiver, payment.method, payment.amount)
    }
  }

  for (const sale of sales) {
    if (sale.voidedAt) {
      summary.voidedCount += 1
      summary.voidedTotal += sale.total
    } else {
      for (const item of sale.items) {
        if (item.product.kind === 'visit') {
          summary.visitors += item.quantity
          summary.visitTotal += item.subtotal
        } else {
          summary.productTotal += item.subtotal

          let productRow = summary.products.find((row) => row.name === item.product.name)
          if (!productRow) {
            productRow = { name: item.product.name, quantity: 0, total: 0 }
            summary.products.push(productRow)
          }
          productRow.quantity += item.quantity
          productRow.total += item.subtotal
        }
      }
      addMoney(summary, sale.recorder, sale.method, sale.total)
    }
  }

  summary.total = summary.visitTotal + summary.membershipTotal + summary.productTotal

  res.json({ status: 'success', data: { date: toDateOnly(day), summary } })
})

module.exports = router
