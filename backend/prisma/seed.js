const bcrypt = require('bcryptjs')
const prisma = require('../src/db')
const { todayWita, addDays } = require('../src/utils/date')

// Semua data di sini dummy, jangan diisi data member asli
const today = todayWita()
const daysFromToday = (n) => addDays(today, n)

// Barang di kasir, harganya dari Gopa Gym kecuali air yang masih contoh
const products = [
  { name: 'Tamu Harian', kind: 'visit', unit: 'orang', price: 10000 },
  { name: 'Susu Protein', kind: 'goods', unit: null, price: 10000 },
  { name: 'Amino', kind: 'goods', unit: 'biji', price: 6000 },
  { name: 'Oxy Burn', kind: 'goods', unit: 'tablet', price: 8000 },
  { name: 'Creatine', kind: 'goods', unit: null, price: 15000 },
  { name: 'Flimty', kind: 'goods', unit: 'sachet', price: 25000 },
  { name: 'Air Mineral', kind: 'goods', unit: 'botol', price: 5000 },
]

// Tarif dan suplemen di bawah buat tabel rekap manual, ikut dihapus bareng tabelnya
const tarif = [
  { kode_item: 'tarif_visit_harian', nama_item: 'Tiket Harian', harga_aktif: 10000 },
  { kode_item: 'harga_air_mineral', nama_item: 'Air Mineral', harga_aktif: 5000 },
]

// Harga asli dari Gopa Gym (info Dwi, 3 Des 2026)
const suplemen = [
  { nama_produk: 'Susu Protein', harga_satuan: 10000 },
  { nama_produk: 'Amino (per biji)', harga_satuan: 6000 },
  { nama_produk: 'Oxy Burn (per tablet)', harga_satuan: 8000 },
  { nama_produk: 'Creatine', harga_satuan: 15000 },
  { nama_produk: 'Flimty (per sachet)', harga_satuan: 25000 },
]

// Gym cuma punya paket bulanan
const packages = [
  { name: 'Bulanan', durationDays: 30, price: 100000 },
]

// periods = hari mulai tiap periode (relatif dari hari ini), biar status member beda-beda
const members = [
  { memberCode: 'GPA-0001', fullName: 'Member Contoh 1', gender: 'male', periods: [-10] }, // aktif
  { memberCode: 'GPA-0002', fullName: 'Member Contoh 2', gender: 'female', periods: [-27] }, // habis 2 hari lagi
  { memberCode: 'GPA-0003', fullName: 'Member Contoh 3', gender: 'male', periods: [-60] }, // udah habis
  { memberCode: 'GPA-0004', fullName: 'Member Contoh 4', gender: 'female', periods: [-40, -10] }, // pernah perpanjang
  { memberCode: 'GPA-0005', fullName: 'Member Contoh 5', gender: 'male', periods: [] }, // belum pernah aktif
]

const main = async () => {
  const password = process.env.SEED_ADMIN_PASSWORD
  if (!password) {
    throw new Error('Isi SEED_ADMIN_PASSWORD di .env dulu')
  }

  const passwordHash = await bcrypt.hash(password, 10)
  const admin = await prisma.user.upsert({
    where: { username: 'admin' },
    update: { passwordHash },
    create: { name: 'Admin Gopa Gym', username: 'admin', email: 'admin@example.com', role: 'admin', passwordHash },
  })

  for (const pkg of packages) {
    const exists = await prisma.package.findFirst({ where: { name: pkg.name } })
    if (!exists) {
      await prisma.package.create({ data: { ...pkg, description: 'Data contoh' } })
    }
  }
  const monthly = await prisma.package.findFirstOrThrow({ where: { name: 'Bulanan' } })

  for (const [i, { periods, ...member }] of members.entries()) {
    const saved = await prisma.member.upsert({
      where: { memberCode: member.memberCode },
      update: {},
      create: {
        ...member,
        phone: `08120000000${i + 1}`,
        address: `Alamat Contoh ${i + 1}`,
        joinedAt: daysFromToday(periods[0] ?? -5),
      },
    })

    // Riwayat lama dihapus dulu biar tanggalnya selalu relatif ke hari ini
    await prisma.payment.deleteMany({ where: { membership: { memberId: saved.id } } })
    await prisma.membership.deleteMany({ where: { memberId: saved.id } })

    for (const [index, start] of periods.entries()) {
      await prisma.membership.create({
        data: {
          memberId: saved.id,
          packageId: monthly.id,
          type: index === 0 ? 'activation' : 'renewal',
          startDate: daysFromToday(start),
          endDate: daysFromToday(start + monthly.durationDays - 1),
          price: monthly.price,
          createdBy: admin.id,
          payment: {
            create: { amount: monthly.price, method: 'cash', receivedBy: admin.id, paidAt: daysFromToday(start) },
          },
        },
      })
    }
  }

  // Produk yang udah ada gak ditimpa, harganya mungkin udah diubah admin
  for (const product of products) {
    const exists = await prisma.product.findFirst({ where: { name: product.name } })
    if (!exists) {
      await prisma.product.create({ data: product })
    }
  }

  // Tarif yang udah diubah owner gak ditimpa
  for (const item of tarif) {
    await prisma.pengaturanTarif.upsert({ where: { kode_item: item.kode_item }, update: {}, create: item })
  }

  for (const produk of suplemen) {
    const exists = await prisma.produkSuplemen.findFirst({ where: { nama_produk: produk.nama_produk } })
    if (!exists) {
      await prisma.produkSuplemen.create({ data: produk })
    }
  }

  console.log(`Seed selesai: 1 admin, ${packages.length} paket, ${members.length} member, ${products.length} produk, ${tarif.length} tarif, ${suplemen.length} suplemen`)
}

main()
  .catch((err) => {
    console.error(err.message)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
