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
