const DAY = 24 * 60 * 60 * 1000

// Tanggal hari ini versi WITA, jam 00:00 UTC biar pas disimpan ke kolom DATE
const todayWita = () => new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Makassar' }))

const addDays = (date, n) => new Date(date.getTime() + n * DAY)

const daysBetween = (from, to) => Math.round((to.getTime() - from.getTime()) / DAY)

// Kolom DATE dikirim ke frontend sebagai YYYY-MM-DD, bukan timestamp
const toDateOnly = (date) => date.toISOString().slice(0, 10)

// new Date('2026-02-31') gak error tapi geser jadi 3 Maret, jadi hasilnya dicocokin lagi ke teks aslinya
const isValidDate = (text) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return false
  }
  const date = new Date(text)
  return !Number.isNaN(date.getTime()) && toDateOnly(date) === text
}

module.exports = { todayWita, addDays, daysBetween, toDateOnly, isValidDate }
