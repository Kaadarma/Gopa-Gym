const config = require('../config')

// Lewat API Resend langsung pakai fetch, jadi gak perlu nambah library
const sendEmail = async ({ to, subject, html }) => {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: config.mailFrom, to, subject, html }),
  })
  if (!response.ok) {
    const detail = await response.text()
    throw new Error(`Resend membalas status ${response.status}: ${detail}`)
  }
}

module.exports = { sendEmail }
