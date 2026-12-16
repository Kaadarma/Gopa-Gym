// Isi database dari data buku catatan pembayaran Gopa Gym (CSV dari tim Data Science).
// 1 baris CSV = 1 kali bayar paket Bulanan. Dijalankan terpisah dari seed.js:
//
//   npm run seed:buku -- --dry-run     lihat ringkasan dulu, database tidak disentuh
//   npm run seed:buku                  impor beneran
//   npm run seed:buku -- --anonim      nama member diganti "Member Buku 001", dst
//   npm run seed:buku -- path/ke/file.csv
//
// Syarat: migrasi sudah jalan dan seed.js sudah pernah dijalankan (butuh akun admin dan paket Bulanan).
// File CSV berisi nama asli, jadi taruh di prisma/data/ (diabaikan git) dan jangan di-commit.
const fs = require('node:fs')
const path = require('node:path')
const { addDays, toDateOnly } = require('../src/utils/date')

const DEFAULT_FILE = path.join(__dirname, 'data', 'data_member_gopa_gym_2026-v2.csv')
const PACKAGE_NAME = 'Bulanan'
const PACKAGE_DAYS = 30
const PACKAGE_PRICE = 100000
// Tanda di Payment.note supaya impor ulang tahu baris mana yang sudah masuk
const NOTE_PREFIX = 'buku#'

// Ejaan yang jelas sama orangnya (alamat sama, beda satu-dua huruf). Sisanya cuma dilaporkan, tidak digabung
const ALIAS = {
  thoriq: 'thooriq',
  'teguh antony': 'teguh anthony',
  'rossa amelia': 'rosa amelia',
  'ketut suwantra': 'ketut suwantara',
  'ketut swantra': 'ketut suwantara',
}

const TITLE = /^(pak|pk|bapak|bu|ibu|bli|mas|mbak|kak)\.?\s+/

// Catatan yang artinya belum jelas, perlu dicek ke pemilik gym
const NEEDS_REVIEW = /(kurang|\(250\)|minggu|paket 3 bulan)/i

const parseCsv = (text) => {
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  const input = text.replace(/^\uFEFF/, '')

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    if (quoted) {
      if (ch === '"' && input[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') {
        quoted = false
      } else {
        cell += ch
      }
    } else if (ch === '"') {
      quoted = true
    } else if (ch === ',') {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else {
      cell += ch
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }

  const [header, ...body] = rows.filter((r) => r.some((c) => c.trim() !== ''))
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), (r[i] ?? '').trim()])))
}

const normalizeName = (raw) => {
  const base = raw
    .toLowerCase()
    .trim()
    .replace(TITLE, '')
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return ALIAS[base] ?? base
}

// Seberapa mirip dua nama, 0 sampai 1
const similarity = (a, b) => {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i])
  for (let j = 1; j <= b.length; j++) dp[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
  }
  return 1 - dp[a.length][b.length] / Math.max(a.length, b.length, 1)
}

const pickDisplayName = (rawNames) => {
  const count = new Map()
  for (const n of rawNames) count.set(n, (count.get(n) ?? 0) + 1)
  return [...count.entries()].sort((x, y) => y[1] - x[1] || x[0].length - y[0].length)[0][0]
}

// Mengubah baris CSV jadi rencana impor. Tidak menyentuh database, jadi bisa dites sendiri
const buildPlan = (rows, { anonim = false } = {}) => {
  const skipped = []
  const groups = new Map()

  for (const r of rows) {
    const row = { id: Number(r.id), bulan: r.bulan_pencatatan, noUrut: r.no_urut_buku, nama: r.nama, alamat: r.alamat, tanggal: r.tanggal_bayar, catatan: r.catatan }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.tanggal) || Number.isNaN(new Date(row.tanggal).getTime())) {
      skipped.push({ ...row, reason: 'Tanggal bayar tidak valid' })
      continue
    }
    if (/dicoret/i.test(row.catatan)) {
      skipped.push({ ...row, reason: 'Baris dicoret di buku' })
      continue
    }
    const key = `${normalizeName(row.nama)}|${row.alamat}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(row)
  }

  const ordered = [...groups.entries()]
    .map(([key, list]) => ({ key, list: list.sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.id - b.id) }))
    .sort((a, b) => a.list[0].tanggal.localeCompare(b.list[0].tanggal) || a.list[0].id - b.list[0].id)

  const review = []
  const persons = ordered.map(({ key, list }, index) => {
    const periods = []
    let previousEnd = null
    for (const row of list) {
      const paidOn = new Date(row.tanggal)
      // Sama seperti POST /memberships: masih aktif berarti perpanjangan, mulai sehari setelah habis
      const isRenewal = previousEnd !== null && previousEnd >= paidOn
      const start = isRenewal ? addDays(previousEnd, 1) : paidOn
      const end = addDays(start, PACKAGE_DAYS - 1)
      previousEnd = end

      const noteParts = [`${NOTE_PREFIX}${row.id}`, `${row.bulan} no ${row.noUrut}`]
      if (row.catatan && !anonim) noteParts.push(row.catatan)
      if (NEEDS_REVIEW.test(row.catatan)) review.push({ ...row, nama: anonim ? '(disembunyikan)' : row.nama })

      periods.push({
        csvId: row.id,
        type: isRenewal ? 'renewal' : 'activation',
        startDate: toDateOnly(start),
        endDate: toDateOnly(end),
        paidAt: `${row.tanggal}T12:00:00+08:00`,
        method: /\(tf\)/i.test(row.catatan) ? 'transfer' : 'cash',
        amount: PACKAGE_PRICE,
        note: noteParts.join(' | '),
      })
    }

    return {
      key,
      fullName: anonim ? `Member Buku ${String(index + 1).padStart(3, '0')}` : pickDisplayName(list.map((r) => r.nama)),
      address: list[0].alamat,
      joinedAt: list[0].tanggal,
      periods,
    }
  })

  // Untuk dicek manual, tidak mengubah hasil impor
  const nearDuplicates = []
  const sameNameOtherAddress = new Map()
  for (const [i, a] of persons.entries()) {
    const nameA = a.key.split('|')[0]
    for (const b of persons.slice(i + 1)) {
      const nameB = b.key.split('|')[0]
      if (a.address === b.address && similarity(nameA, nameB) >= 0.85) {
        nearDuplicates.push([a, b])
      }
      if (nameA === nameB && a.address !== b.address) {
        sameNameOtherAddress.set(nameA, [...new Set([...(sameNameOtherAddress.get(nameA) ?? [a.address]), b.address])])
      }
    }
  }

  return { persons, skipped, review, nearDuplicates, sameNameOtherAddress, totalRows: rows.length }
}

const printReport = (plan, { anonim }) => {
  const memberships = plan.persons.reduce((n, p) => n + p.periods.length, 0)
  console.log(`Baris CSV           : ${plan.totalRows}`)
  console.log(`Dilewati            : ${plan.skipped.length}`)
  console.log(`Member              : ${plan.persons.length}`)
  console.log(`Membership/pembayaran: ${memberships}`)

  for (const s of plan.skipped) {
    console.log(`  - dilewati id ${s.id} (${s.reason}): ${anonim ? '(disembunyikan)' : s.nama}, ${s.tanggal}`)
  }
  if (plan.review.length > 0) {
    console.log('\nCatatan yang artinya belum jelas. Tetap diimpor sebagai paket Bulanan Rp100.000, cek ke pemilik gym:')
    for (const r of plan.review) console.log(`  - id ${r.id}, ${r.nama}, ${r.tanggal}: ${r.catatan}`)
  }
  if (plan.nearDuplicates.length > 0) {
    console.log('\nNama mirip di alamat yang sama. Dianggap orang berbeda, gabungkan lewat ALIAS kalau ternyata sama:')
    for (const [a, b] of plan.nearDuplicates) {
      console.log(`  - ${anonim ? a.key.split('|')[0].length + ' huruf' : a.fullName} / ${anonim ? b.key.split('|')[0].length + ' huruf' : b.fullName} (${a.address})`)
    }
  }
  if (plan.sameNameOtherAddress.size > 0) {
    console.log(`\nNama sama tapi alamat beda: ${plan.sameNameOtherAddress.size} nama, dianggap orang berbeda.`)
  }
}

const main = async () => {
  const args = process.argv.slice(2)
  const dryRun = args.includes('--dry-run')
  const anonim = args.includes('--anonim')
  const file = args.find((a) => !a.startsWith('--')) ?? DEFAULT_FILE

  if (!fs.existsSync(file)) {
    throw new Error(`File CSV tidak ditemukan: ${file}\nTaruh di backend/prisma/data/ atau tulis path-nya sebagai argumen.`)
  }
  const plan = buildPlan(parseCsv(fs.readFileSync(file, 'utf8')), { anonim })
  printReport(plan, { anonim })

  if (dryRun) {
    console.log('\nDry run: database tidak diubah.')
    return
  }

  const prisma = require('../src/db')
  try {
    const admin =
      (await prisma.user.findFirst({ where: { email: 'admin@example.com', role: 'admin', isActive: true } })) ??
      (await prisma.user.findFirst({ where: { role: 'admin', isActive: true }, orderBy: { createdAt: 'asc' } }))
    if (!admin) {
      throw new Error('Akun admin belum ada. Jalankan npx prisma db seed dulu.')
    }
    const pkg =
      (await prisma.package.findFirst({ where: { name: PACKAGE_NAME } })) ??
      (await prisma.package.create({ data: { name: PACKAGE_NAME, durationDays: PACKAGE_DAYS, price: PACKAGE_PRICE } }))

    // Baris yang sudah pernah diimpor dikenali dari catatan pembayarannya
    const imported = await prisma.payment.findMany({
      where: { note: { startsWith: NOTE_PREFIX } },
      select: { note: true, membership: { select: { memberId: true } } },
    })
    const memberByCsvId = new Map(imported.map((p) => [Number(p.note.match(/^buku#(\d+)/)[1]), p.membership.memberId]))

    const last = await prisma.member.findFirst({ orderBy: { memberCode: 'desc' } })
    let codeNumber = last ? Number(last.memberCode.split('-')[1]) : 0

    const toMembership = (p) => ({
      packageId: pkg.id,
      type: p.type,
      startDate: new Date(p.startDate),
      endDate: new Date(p.endDate),
      price: pkg.price,
      createdBy: admin.id,
      payment: {
        create: {
          amount: p.amount,
          method: p.method,
          paidAt: new Date(p.paidAt),
          receivedBy: admin.id,
          note: p.note,
          isBackfill: true,
        },
      },
    })

    let createdMembers = 0
    let reusedMembers = 0
    let createdMemberships = 0
    let alreadyImported = 0

    for (const person of plan.persons) {
      const fresh = person.periods.filter((p) => !memberByCsvId.has(p.csvId))
      alreadyImported += person.periods.length - fresh.length
      if (fresh.length === 0) continue

      const knownId = person.periods.map((p) => memberByCsvId.get(p.csvId)).find(Boolean)
      const existing =
        knownId ??
        (anonim
          ? null
          : (await prisma.member.findFirst({ where: { fullName: person.fullName, address: person.address, deletedAt: null } }))?.id)

      if (existing) {
        await prisma.$transaction(fresh.map((p) => prisma.membership.create({ data: { memberId: existing, ...toMembership(p) } })))
        reusedMembers++
      } else {
        codeNumber++
        await prisma.member.create({
          data: {
            memberCode: `GPA-${String(codeNumber).padStart(4, '0')}`,
            fullName: person.fullName,
            // Buku catatan tidak punya nomor telepon, admin mengisinya nanti lewat edit member
            phone: '-',
            address: person.address,
            joinedAt: new Date(person.joinedAt),
            memberships: { create: fresh.map(toMembership) },
          },
        })
        createdMembers++
      }
      createdMemberships += fresh.length
    }

    console.log(`\nSelesai: ${createdMembers} member baru, ${reusedMembers} member lama ditambah riwayat, ${createdMemberships} pembayaran masuk, ${alreadyImported} baris sudah pernah diimpor.`)
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message)
    process.exitCode = 1
  })
}

module.exports = { parseCsv, buildPlan, normalizeName, main }
