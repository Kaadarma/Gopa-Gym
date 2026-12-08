const DAY = 24 * 60 * 60 * 1000

// Tanggal hari ini versi WITA, jam 00:00 UTC biar pas disimpan ke kolom DATE
const todayWita = () => new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Makassar' }))

const addDays = (date, n) => new Date(date.getTime() + n * DAY)

module.exports = { todayWita, addDays }
