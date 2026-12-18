const express = require('express')
const prisma = require('../db')
const { ClientError, NotFoundError } = require('../errors')
const { toDateOnly } = require('../utils/date')
const { withLatestMembership, formatMember } = require('../services/member')
const { withDetails, formatMembership } = require('../services/membership')

const router = express.Router()

// Member dicari dari token, bukan dari URL, jadi gak bisa buka data member lain
router.get('/', async (req, res) => {
  const member = await prisma.member.findUnique({
    where: { userId: req.user.id },
    include: withLatestMembership,
  })
  if (!member) {
    throw new NotFoundError('Member tidak ditemukan')
  }
  // Token lama masih berlaku sampai sehari, jadi member yang dinonaktifin langsung disuruh login ulang
  if (member.deletedAt) {
    throw new ClientError('Sesi login tidak valid, silakan login ulang', 401)
  }

  // Periode yang dibatalkan udah gak berlaku, jadi gak usah ditampilin ke member
  const memberships = await prisma.membership.findMany({
    where: { memberId: member.id, voidedAt: null },
    orderBy: { startDate: 'desc' },
    include: withDetails,
  })

  const checkin = await prisma.checkin.findFirst({
    where: { memberId: member.id },
    orderBy: { checkedInAt: 'desc' },
  })
  let lastCheckin = null
  if (checkin) {
    lastCheckin = { checkinDate: toDateOnly(checkin.checkinDate), checkedInAt: checkin.checkedInAt }
  }

  res.json({
    status: 'success',
    data: {
      member: formatMember(member),
      memberships: memberships.map(formatMembership),
      lastCheckin,
    },
  })
})

module.exports = router
