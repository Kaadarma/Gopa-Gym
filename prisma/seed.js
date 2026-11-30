const bcrypt = require('bcryptjs')
const prisma = require('../src/db')

// Semua data di sini dummy, jangan diisi data member asli
const DAY = 24 * 60 * 60 * 1000

// Kolom DATE disimpan jam 00:00 UTC, jadi tanggalnya diambil versi WITA dulu
const todayWita = new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Makassar' }))
const daysFromToday = (n) => new Date(todayWita.getTime() + n * DAY)

const packages = [
  { name: 'Bulanan', durationDays: 30, price: 150000 },
  { name: '3 Bulan', durationDays: 90, price: 400000 },
]

// periods = hari mulai tiap periode (relatif dari hari ini), biar status member beda-beda
const members = [
  { memberCode: 'GG-0001', fullName: 'Member Contoh 1', gender: 'male', periods: [-10] }, // aktif
  { memberCode: 'GG-0002', fullName: 'Member Contoh 2', gender: 'female', periods: [-27] }, // habis 2 hari lagi
  { memberCode: 'GG-0003', fullName: 'Member Contoh 3', gender: 'male', periods: [-60] }, // udah habis
  { memberCode: 'GG-0004', fullName: 'Member Contoh 4', gender: 'female', periods: [-40, -10] }, // pernah perpanjang
  { memberCode: 'GG-0005', fullName: 'Member Contoh 5', gender: 'male', periods: [] }, // belum pernah aktif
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
    create: { name: 'Admin Gopa Gym', username: 'admin', role: 'admin', passwordHash },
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

  console.log(`Seed selesai: 1 admin, ${packages.length} paket, ${members.length} member`)
}

main()
  .catch((err) => {
    console.error(err.message)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
