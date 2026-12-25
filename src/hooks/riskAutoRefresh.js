// Pengambilan ulang otomatis data risiko untuk halaman yang sedang terbuka.
//
// Data produksi diperbarui berkala di server (GitHub Actions tiap 3 jam ke
// Supabase), tetapi halaman yang sudah terbuka tidak akan melihat data baru
// bila hanya mengambil sekali saat dimuat. Penjadwal ini mengambil ulang:
//   - berkala tiap RISK_AUTO_REFRESH_INTERVAL_MS (10 menit), dan
//   - segera saat tab kembali terlihat (visibilitychange) atau jendela
//     kembali fokus (focus), karena selama tab tersembunyi interval
//     dilewati agar tidak membuang permintaan.
//
// Pengambilan ulang bersifat senyap: pemanggil mempertahankan data lama di
// layar sampai data baru tiba, dan kegagalan hanya dilaporkan lewat
// onFailure tanpa mengosongkan data yang sedang tampil. Pilihan pengguna
// (tanggal, wilayah, filter) tidak disentuh sama sekali di sini.

export const RISK_AUTO_REFRESH_INTERVAL_MS = 10 * 60 * 1000

export function createRiskAutoRefresh({
  fetchRisks,
  onSuccess,
  onFailure,
  intervalMs = RISK_AUTO_REFRESH_INTERVAL_MS,
  documentRef = globalThis.document,
  windowRef = globalThis.window,
  setIntervalFn = globalThis.setInterval,
  clearIntervalFn = globalThis.clearInterval,
} = {}) {
  let timerId = null
  let inFlight = null
  let stopped = true

  const isVisible = () => !documentRef || documentRef.visibilityState !== 'hidden'

  function refreshNow(reason = 'manual') {
    if (inFlight) return inFlight
    const controller = new AbortController()
    inFlight = (async () => {
      try {
        const records = await fetchRisks({ signal: controller.signal })
        if (!stopped) onSuccess(records, reason)
        return records
      } catch (error) {
        if (!stopped && error?.name !== 'AbortError') onFailure(error, reason)
        return null
      } finally {
        inFlight = null
      }
    })()
    inFlight.abort = () => controller.abort()
    return inFlight
  }

  const handleVisibilityChange = () => {
    if (isVisible()) refreshNow('visible')
  }
  const handleFocus = () => {
    if (isVisible()) refreshNow('focus')
  }
  const handleInterval = () => {
    // Tab tersembunyi: lewati. Saat tab terlihat lagi, visibilitychange
    // langsung mengambil data terbaru, jadi tidak ada yang terlewat.
    if (isVisible()) refreshNow('interval')
  }

  function start() {
    if (!stopped) return
    stopped = false
    timerId = setIntervalFn(handleInterval, intervalMs)
    documentRef?.addEventListener?.('visibilitychange', handleVisibilityChange)
    windowRef?.addEventListener?.('focus', handleFocus)
  }

  function stop() {
    stopped = true
    if (timerId !== null) clearIntervalFn(timerId)
    timerId = null
    documentRef?.removeEventListener?.('visibilitychange', handleVisibilityChange)
    windowRef?.removeEventListener?.('focus', handleFocus)
    inFlight?.abort?.()
  }

  return { start, stop, refreshNow }
}
