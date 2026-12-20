import { useEffect, useState } from 'react'
import {
  createNotificationSubscription,
  deleteNotificationSubscription,
  getNotificationSubscription,
  updateNotificationSubscription,
} from '../services/notificationsApi'

const STORAGE_PREFIX = 'siagasumut.notification.'

function readSavedSubscription(regionCode) {
  try {
    const raw = window.sessionStorage.getItem(`${STORAGE_PREFIX}${regionCode}`)
    if (!raw) return null
    const value = JSON.parse(raw)
    if (
      typeof value?.id !== 'string'
      || typeof value?.managementToken !== 'string'
      || !['telegram', 'whatsapp'].includes(value?.channel)
    ) return null
    return value
  } catch {
    return null
  }
}

function saveSubscription(regionCode, value) {
  window.sessionStorage.setItem(`${STORAGE_PREFIX}${regionCode}`, JSON.stringify(value))
}

function clearSubscription(regionCode) {
  window.sessionStorage.removeItem(`${STORAGE_PREFIX}${regionCode}`)
}

export default function NotificationSettings({
  regionCode,
  regionName,
  hazardType,
  isFavorite,
  favoriteRegions = [],
}) {
  const [saved, setSaved] = useState(() => readSavedSubscription(regionCode))
  const [subscription, setSubscription] = useState(null)
  const [targetRegionCode, setTargetRegionCode] = useState(regionCode)
  const [hazard, setHazard] = useState(hazardType)
  const [threshold, setThreshold] = useState('Tinggi')
  const [consent, setConsent] = useState(false)
  const [channel, setChannel] = useState('telegram')
  const [activationUrl, setActivationUrl] = useState('')
  const [managementTokenForCopy, setManagementTokenForCopy] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    if (!saved) {
      return () => { active = false }
    }
    getNotificationSubscription(saved.id, saved.managementToken)
      .then((result) => {
        if (active) {
          if (result.status === 'unsubscribed') {
            clearSubscription(result.regionCode)
            setSaved(null)
            setSubscription(null)
          } else {
            setSubscription(result)
            setTargetRegionCode(result.regionCode)
            setHazard(result.hazardType)
            setThreshold(result.threshold)
          }
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(`Status langganan tidak dapat dimuat: ${requestError.message}`)
          setSubscription(null)
        }
      })
    return () => { active = false }
  }, [regionCode, saved])

  if (import.meta.env?.VITE_ENABLE_NOTIFICATIONS === 'false') return null

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const payload = {
        regionCode: targetRegionCode,
        hazardType: hazard,
        threshold,
        ...(saved ? {} : { channel }),
        consent: true,
      }
      const result = saved
        ? await updateNotificationSubscription(saved.id, saved.managementToken, payload)
        : await createNotificationSubscription(payload)
      const nextSaved = {
        id: result.subscription.id,
        managementToken: result.managementToken,
        channel: result.subscription.channel,
      }
      try {
        const previousRegionCode = subscription?.regionCode || regionCode
        if (previousRegionCode !== result.subscription.regionCode) {
          clearSubscription(previousRegionCode)
        }
        saveSubscription(result.subscription.regionCode, nextSaved)
        setManagementTokenForCopy('')
      } catch {
        setManagementTokenForCopy(result.managementToken)
      }
      setSaved(nextSaved)
      setSubscription(result.subscription)
      setTargetRegionCode(result.subscription.regionCode)
      setActivationUrl(result.activationUrl)
      setConsent(false)
      setMessage('Persetujuan tersimpan. Aktifkan kanal melalui tautan resmi berikut sebelum notifikasi dikirim.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Langganan gagal diproses.')
    } finally {
      setBusy(false)
    }
  }

  async function refreshStatus() {
    if (!saved) return
    setBusy(true)
    setError('')
    try {
      const result = await getNotificationSubscription(saved.id, saved.managementToken)
      if (result.status === 'unsubscribed') {
        clearSubscription(result.regionCode)
        setSaved(null)
        setSubscription(null)
      } else {
        setSubscription(result)
        setTargetRegionCode(result.regionCode)
      }
      setMessage(`Status langganan: ${result.status}.`)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Status langganan gagal dimuat.')
    } finally {
      setBusy(false)
    }
  }

  async function unsubscribe() {
    if (!saved) return
    setBusy(true)
    setError('')
    try {
      await deleteNotificationSubscription(saved.id, saved.managementToken)
      clearSubscription(subscription?.regionCode || regionCode)
      setSaved(null)
      setSubscription(null)
      setActivationUrl('')
      setManagementTokenForCopy('')
      setMessage('Langganan dihentikan. Pengiriman berikutnya tidak akan ditujukan ke kanal ini.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Langganan gagal dihentikan.')
    } finally {
      setBusy(false)
    }
  }

  const activeChannel = saved?.channel || channel
  const canManage = isFavorite || Boolean(saved)
  const selectedRegionName = favoriteRegions.find((region) => region.code === targetRegionCode)?.name
    || subscription?.regionName
    || (targetRegionCode === regionCode ? regionName : targetRegionCode)

  return (
    <section aria-labelledby="notification-settings-title" className="space-y-3 rounded-xl border border-sky-200 bg-sky-50/60 p-3">
      <div>
        <h3 id="notification-settings-title" className="text-sm font-bold text-slate-900">
          Notifikasi risiko wilayah
        </h3>
        <p className="mt-1 text-xs text-slate-700">
          {canManage
            ? `Atur pemberitahuan kenaikan risiko untuk ${selectedRegionName}.`
            : 'Simpan wilayah ini sebagai favorit untuk mengatur notifikasi.'}
        </p>
      </div>

      {canManage && (
        <>
          {subscription && (
            <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700">
              <p>
                Status: <strong>{subscription.status}</strong> · {activeChannel} ·
                {' '}{subscription.hazardType === 'flood' ? 'banjir' : 'longsor'} ·
                {' '}ambang {subscription.threshold}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={refreshStatus}
                  disabled={busy}
                  className="min-h-11 rounded-md border border-slate-300 px-3 font-semibold disabled:opacity-60"
                >
                  Perbarui status
                </button>
                <button
                  type="button"
                  onClick={unsubscribe}
                  disabled={busy}
                  className="min-h-11 rounded-md border border-red-300 px-3 font-semibold text-red-800 disabled:opacity-60"
                >
                  Berhenti berlangganan
                </button>
              </div>
            </div>
          )}

          {saved && !subscription && (
            <button
              type="button"
              onClick={refreshStatus}
              disabled={busy}
              className="min-h-11 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold disabled:opacity-60"
            >
              Coba muat status langganan
            </button>
          )}

          {(!subscription || subscription.status !== 'unsubscribed') && (
            <form onSubmit={submit} className="space-y-2">
              <label className="block text-xs font-medium text-slate-700">
                Wilayah favorit
                <select
                  value={targetRegionCode}
                  onChange={(event) => setTargetRegionCode(event.target.value)}
                  className="mt-1 min-h-11 w-full rounded-md border border-slate-300 bg-white px-2"
                >
                  {!favoriteRegions.some((region) => region.code === targetRegionCode) && (
                    <option value={targetRegionCode}>{selectedRegionName}</option>
                  )}
                  {favoriteRegions.map((region) => (
                    <option key={region.code} value={region.code}>{region.name}</option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-medium text-slate-700">
                Jenis bahaya
                <select
                  value={hazard}
                  onChange={(event) => setHazard(event.target.value)}
                  className="mt-1 min-h-11 w-full rounded-md border border-slate-300 bg-white px-2"
                >
                  <option value="flood">Banjir</option>
                  <option value="landslide">Tanah longsor</option>
                </select>
              </label>
              <label className="block text-xs font-medium text-slate-700">
                Ambang pemberitahuan
                <select
                  value={threshold}
                  onChange={(event) => setThreshold(event.target.value)}
                  className="mt-1 min-h-11 w-full rounded-md border border-slate-300 bg-white px-2"
                >
                  <option value="Tinggi">Tinggi atau lebih</option>
                  <option value="Sangat Tinggi">Sangat Tinggi</option>
                </select>
              </label>
              {!saved && (
                <label className="block text-xs font-medium text-slate-700">
                  Kanal resmi
                  <select
                    value={channel}
                    onChange={(event) => setChannel(event.target.value)}
                    className="mt-1 min-h-11 w-full rounded-md border border-slate-300 bg-white px-2"
                  >
                    <option value="telegram">Bot Telegram SiagaSumut</option>
                    <option value="whatsapp">WhatsApp Business</option>
                  </select>
                </label>
              )}
              <label className="flex items-start gap-2 py-1 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(event) => setConsent(event.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-sky-700"
                  required
                />
                <span>
                  Saya setuju menerima notifikasi risiko untuk wilayah, bahaya, dan ambang di atas.
                  Kanal hanya aktif setelah saya memulai percakapan dan mengonfirmasi melalui tautan resmi.
                  Persetujuan dapat dicabut kapan saja.
                </span>
              </label>
              <button
                type="submit"
                disabled={!consent || busy}
                className="min-h-11 w-full rounded-lg bg-slate-900 px-3 text-sm font-semibold text-white disabled:opacity-60"
              >
                {busy ? 'Menyimpan…' : saved ? 'Ubah pengaturan' : 'Mulai langganan'}
              </button>
            </form>
          )}
        </>
      )}

      {activationUrl && (
        <a
          href={activationUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center font-semibold text-blue-800 underline"
        >
          Aktifkan via {activeChannel === 'telegram' ? 'Telegram' : 'WhatsApp Business'}
        </a>
      )}
      {managementTokenForCopy && (
        <p className="break-all text-[11px] text-amber-900">
          Penyimpanan sesi browser ditolak. Salin token pengelolaan ini dan simpan secara aman untuk mengubah
          atau menghentikan langganan: <code>{managementTokenForCopy}</code>
        </p>
      )}
      {saved && !managementTokenForCopy && (
        <p className="text-[11px] text-slate-600">
          Token pengelolaan disimpan hanya pada sesi tab ini. Langganan dapat dikelola dari tab tersebut.
        </p>
      )}
      {message && <p role="status" className="text-xs text-slate-700">{message}</p>}
      {error && <p role="alert" className="text-xs text-red-800">{error}</p>}
      {!canManage && (
        <p className="text-xs text-slate-600">
          Notifikasi tidak diaktifkan otomatis; simpan wilayah sebagai favorit terlebih dahulu.
        </p>
      )}
    </section>
  )
}
