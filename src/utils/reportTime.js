const REPORT_RETENTION_MS = 7 * 24 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

export function formatReportTime(value, now = Date.now()) {
  const createdAt = new Date(value)
  if (Number.isNaN(createdAt.getTime())) return 'Waktu tidak diketahui'

  const ageInMinutes = Math.max(0, Math.floor((now - createdAt.getTime()) / 60_000))
  if (ageInMinutes < 1) return 'Baru saja'
  if (ageInMinutes < 60) return `${ageInMinutes} menit lalu`

  const ageInHours = Math.floor(ageInMinutes / 60)
  if (ageInHours < 24) return `${ageInHours} jam lalu`

  const ageInDays = Math.floor(ageInHours / 24)
  if (ageInDays <= 7) return `${ageInDays} hari lalu`

  const dateAndTime = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(createdAt)
  return `${dateAndTime} WIB`
}

export function formatReportRetention(value, now = Date.now()) {
  const createdAt = new Date(value).getTime()
  if (Number.isNaN(createdAt)) return null

  const remainingMs = createdAt + REPORT_RETENTION_MS - now
  if (remainingMs < 0) return null
  if (remainingMs === 0) return 'Segera berakhir'
  if (remainingMs < DAY_MS) return 'Sisa kurang dari 1 hari'
  return `Sisa ${Math.floor(remainingMs / DAY_MS)} hari`
}
