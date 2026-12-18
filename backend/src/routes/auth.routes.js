const crypto = require('crypto')
const express = require('express')
const Joi = require('joi')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const prisma = require('../db')
const config = require('../config')
const { ClientError } = require('../errors')
const { validateBody } = require('../middlewares/validate')
const { sendEmail } = require('../services/email')

const router = express.Router()

const RESET_TOKEN_MINUTES = 30

const loginSchema = Joi.object({
  email: Joi.string().trim().lowercase().required().label('Email'),
  password: Joi.string().required().label('Password'),
})

const forgotPasswordSchema = Joi.object({
  email: Joi.string().trim().lowercase().email().required().label('Email'),
})

const resetPasswordSchema = Joi.object({
  token: Joi.string().required().label('Token'),
  newPassword: Joi.string().min(8).required().label('Password baru'),
})

// Yang disimpan di database cuma hash-nya, biar token di link gak bisa diambil dari database
const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex')

router.post('/login', validateBody(loginSchema), async (req, res) => {
  const { email, password } = req.body

  const user = await prisma.user.findFirst({
    where: { email, isActive: true },
    include: { member: { select: { id: true, deletedAt: true } } },
  })

  // Pesannya sama biar gak ketahuan email mana yang terdaftar
  if (!user) {
    throw new ClientError('Email atau password salah', 401)
  }
  // Nonaktifin member cuma ngisi deletedAt, isActive di users gak ikut berubah
  if (user.member && user.member.deletedAt) {
    throw new ClientError('Email atau password salah', 401)
  }
  const isPasswordMatch = await bcrypt.compare(password, user.passwordHash)
  if (!isPasswordMatch) {
    throw new ClientError('Email atau password salah', 401)
  }

  const payload = { id: user.id, role: user.role }
  // Cukup buat satu hari kerja, besoknya login lagi
  const accessToken = jwt.sign(payload, config.jwtSecret, { expiresIn: '1d' })

  res.json({
    status: 'success',
    message: 'Login berhasil',
    data: {
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
        memberId: user.member ? user.member.id : null,
      },
    },
  })
})

router.post('/forgot-password', validateBody(forgotPasswordSchema), async (req, res) => {
  // Pesannya sama walaupun email gak terdaftar, biar gak bisa dipakai ngecek email orang
  const message = 'Jika email terdaftar, link untuk mengatur ulang password sudah dikirim'

  const user = await prisma.user.findFirst({
    where: { email: req.body.email, isActive: true },
    include: { member: { select: { deletedAt: true } } },
  })
  if (!user || (user.member && user.member.deletedAt)) {
    return res.json({ status: 'success', message })
  }

  // Minta link baru bikin link lama gak kepake lagi, soalnya hash-nya ketimpa
  const token = crypto.randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + RESET_TOKEN_MINUTES * 60 * 1000)
  await prisma.user.update({
    where: { id: user.id },
    data: { resetTokenHash: sha256(token), resetTokenExpiresAt: expiresAt },
  })

  const link = `${config.appUrl}/reset-password?token=${token}`
  await sendEmail({
    to: user.email,
    subject: 'Atur ulang password Gopa Gym',
    html: `<p>Kami menerima permintaan untuk mengatur ulang password akun Gopa Gym Anda.</p>
<p><a href="${link}">Atur ulang password</a></p>
<p>Link ini berlaku ${RESET_TOKEN_MINUTES} menit. Abaikan email ini jika Anda tidak memintanya.</p>`,
  })

  res.json({ status: 'success', message })
})

router.post('/reset-password', validateBody(resetPasswordSchema), async (req, res) => {
  const { token, newPassword } = req.body

  const user = await prisma.user.findFirst({
    where: { resetTokenHash: sha256(token), resetTokenExpiresAt: { gt: new Date() } },
  })
  if (!user) {
    throw new ClientError('Link reset password tidak valid atau sudah kedaluwarsa')
  }

  const passwordHash = await bcrypt.hash(newPassword, 10)
  // Token dikosongin lagi biar link-nya cuma bisa dipakai sekali
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash, resetTokenHash: null, resetTokenExpiresAt: null },
  })
  res.json({ status: 'success', message: 'Password berhasil diatur ulang, silakan login' })
})

module.exports = router
