import { useEffect, useMemo, useState } from 'react'
import { Bell, BellOff } from 'lucide-react'
import { REGIONS } from '../data/regions'
import {
  deletePushSubscription,
  getVapidPublicKey,
  savePushSubscription,
} from '../services/notificationsApi'
import { decodeVapidPublicKey, normalizeRegionCodes } from '../utils/browserPush'

const REGION_CODES_STORAGE_KEY = 'siagasumut.push.region-codes'

function readSavedRegionCodes(fallbackRegionCode) {
  try {
    const saved = window.localStorage.getItem(REGION_CODES_STORAGE_KEY)
    const validCodes = normalizeRegionCodes(saved ? JSON.parse(saved) : [])
    return validCodes.length > 0 ? validCodes : [fallbackRegionCode]
  } catch {
    return [fallbackRegionCode]
  }
}

function saveRegionCodes(regionCodes) {
  window.localStorage.setItem(REGION_CODES_STORAGE_KEY, JSON.stringify(regionCodes))
}

function requiresAppleHomeScreenInstall() {
  const isAppleMobile = /iPhone|iPad|iPod/i.test(navigator.userAgent)
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches
    || navigator.standalone === true
  return isAppleMobile && !isStandalone
}

export default function PushNotificationSettings({ regionCode, regionName }) {
  const [regionCodes, setRegionCodes] = useState(() => readSavedRegionCodes(regionCode))
  const [savedRegionCodes, setSavedRegionCodes] = useState([])
  const [subscription, setSubscription] = useState(null)
  const [permission, setPermission] = useState(
    () => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission),
  )
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [appleInstallRequired] = useState(requiresAppleHomeScreenInstall)

  useEffect(() => {
    let active = true
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return undefined

    navigator.serviceWorker.getRegistration('/')
      .then((registration) => registration?.pushManager.getSubscription())
      .then((existingSubscription) => {
        if (!active || !existingSubscription) return
        const savedCodes = readSavedRegionCodes(regionCode)
        setSubscription(existingSubscription)
        setRegionCodes(savedCodes)
        setSavedRegionCodes(savedCodes)
        if (typeof Notification !== 'undefined') setPermission(Notification.permission)
      })
      .catch(() => {
        if (active) setError('Status peringatan browser belum dapat diperiksa.')
      })

    return () => { active = false }
  }, [regionCode])

  const selectedRegions = useMemo(
    () => REGIONS.filter((region) => regionCodes.includes(region.code)),
    [regionCodes],
  )
  const savedRegions = useMemo(
    () => REGIONS.filter((region) => savedRegionCodes.includes(region.code)),
    [savedRegionCodes],
  )
  const filteredRegions = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('id-ID')
    return normalizedSearch
      ? REGIONS.filter((region) => region.name.toLocaleLowerCase('id-ID').includes(normalizedSearch))
      : REGIONS
  }, [search])
  const selectedNames = selectedRegions.map((region) => region.name)
  const savedNames = savedRegions.map((region) => region.name)
  const selectionChanged = subscription !== null
    && regionCodes.length > 0
    && (
      regionCodes.length !== savedRegionCodes.length
      || regionCodes.some((code) => !savedRegionCodes.includes(code))
    )

  function toggleRegion(code) {
    setRegionCodes((current) => current.includes(code)
      ? current.filter((item) => item !== code)
      : [...current, code])
  }

  async function activate() {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      if (regionCodes.length === 0) {
        setError('Pilih sedikitnya satu kabupaten/kota untuk dipantau.')
        return
      }
      if (appleInstallRequired) {
        setError('Tambahkan SiagaSumut ke Layar Utama iPhone/iPad, lalu buka dari ikon tersebut.')
        return
      }
      if (
        typeof Notification === 'undefined'
        || !('serviceWorker' in navigator)
        || !('PushManager' in window)
      ) {
        setError('Browser ini belum mendukung notifikasi. Coba gunakan browser yang mendukung notifikasi web.')
        return
      }
      if (Notification.permission === 'denied') {
        setPermission('denied')
        setError('Izin notifikasi ditolak. Izinkan notifikasi SiagaSumut dari pengaturan situs/browser, lalu coba lagi.')
        return
      }

      const nextPermission = await Notification.requestPermission()
      setPermission(nextPermission)
      if (nextPermission !== 'granted') {
        setError(nextPermission === 'denied'
          ? 'Izin notifikasi ditolak. Izinkan notifikasi SiagaSumut dari pengaturan situs/browser, lalu coba lagi.'
          : 'Izin notifikasi belum diberikan. Pilih Izinkan agar peringatan dapat diterima.')
        return
      }

      const { publicKey } = await getVapidPublicKey()
      const registration = await navigator.serviceWorker.register('/service-worker.js')
      const readyRegistration = await navigator.serviceWorker.ready
      const currentRegistration = registration.active ? registration : readyRegistration
      let nextSubscription = await currentRegistration.pushManager.getSubscription()
      if (!nextSubscription) {
        nextSubscription = await currentRegistration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeVapidPublicKey(publicKey),
        })
      }
      await savePushSubscription(nextSubscription.toJSON(), regionCodes)
      saveRegionCodes(regionCodes)
      setSubscription(nextSubscription)
      setSavedRegionCodes(regionCodes)
      setMessage(`Peringatan aktif untuk ${selectedNames.join(', ')}.`)
    } catch {
      setError('Peringatan belum berhasil diaktifkan. Periksa koneksi, lalu coba lagi.')
    } finally {
      setBusy(false)
    }
  }

  async function deactivate() {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const currentSubscription = subscription
        || await (await navigator.serviceWorker.ready).pushManager.getSubscription()
      if (!currentSubscription) {
        setSubscription(null)
        setMessage('Peringatan browser sudah tidak aktif.')
        return
      }

      const unsubscribed = await currentSubscription.unsubscribe()
      if (!unsubscribed) {
        setError('Browser belum berhasil mematikan peringatan. Coba lagi dari perangkat ini.')
        return
      }
      setSubscription(null)
      setSavedRegionCodes([])
      try {
        await deletePushSubscription(currentSubscription.toJSON())
        window.localStorage.removeItem(REGION_CODES_STORAGE_KEY)
        setRegionCodes([regionCode])
        setMessage('Peringatan berhasil dimatikan.')
      } catch {
        setError('Peringatan di browser sudah dimatikan, tetapi server belum tersinkron. Coba lagi saat koneksi tersedia.')
      }
    } catch {
      setError('Peringatan belum berhasil dimatikan. Coba lagi dari perangkat ini.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      aria-labelledby="push-notification-title"
      className="space-y-3 rounded-3xl border border-[#DCE5DE] bg-white p-4"
    >
      <div>
        <h3 id="push-notification-title" className="flex items-center gap-2 text-sm font-bold text-[#063B2A]">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#063B2A] text-[#B7F34A]">
            <Bell aria-hidden="true" className="h-4 w-4" />
          </span>
          Peringatan browser
        </h3>
        <p className="mt-2 text-xs leading-relaxed text-[#4A5D54]">
          Aktifkan sekali untuk menerima pemberitahuan otomatis saat level risiko naik, meski situs ditutup.
          Skor adalah indeks kewaspadaan, bukan peluang kejadian atau peringatan resmi. Pantau BMKG dan BPBD.
        </p>
      </div>

      {appleInstallRequired && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          Di iPhone/iPad, tambahkan SiagaSumut ke Layar Utama melalui menu Bagikan. Buka kembali dari ikon
          Layar Utama sebelum mengaktifkan peringatan.
        </p>
      )}

      {permission === 'denied' && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          Izin notifikasi saat ini ditolak. Ubah izin situs SiagaSumut dari pengaturan browser.
        </p>
      )}

      {subscription && (
        <p role="status" className="rounded-2xl border border-[#DCE5DE] bg-[#EFFAF2] p-3 text-xs text-[#0A4D33]">
          Peringatan aktif untuk {savedNames.join(', ') || regionName}.
        </p>
      )}

      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold text-[#1F4F3D]">
          Pilih wilayah yang dipantau ({regionCodes.length} dipilih)
        </legend>
        <label className="block text-xs font-medium text-[#4A5D54]">
          Cari kabupaten/kota
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Contoh: Toba"
            className="mt-1 min-h-11 w-full rounded-full border border-[#DCE5DE] bg-white px-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A4D33]"
          />
        </label>
        <div className="max-h-40 overflow-y-auto rounded-2xl border border-[#DCE5DE] bg-[#EFFAF2] p-2">
          {filteredRegions.map((region) => (
            <label key={region.code} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2 text-xs text-[#1F4F3D] hover:bg-white">
              <input
                type="checkbox"
                checked={regionCodes.includes(region.code)}
                onChange={() => toggleRegion(region.code)}
                className="h-4 w-4 accent-[#0A4D33]"
              />
              {region.name}
              {region.code === regionCode && <span className="text-[#4A5D54]">(wilayah dibuka)</span>}
            </label>
          ))}
          {filteredRegions.length === 0 && (
            <p className="p-2 text-xs text-[#4A5D54]">Kabupaten/kota tidak ditemukan.</p>
          )}
        </div>
      </fieldset>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={activate}
          disabled={busy || (subscription !== null && !selectionChanged)}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#B7F34A] px-4 text-xs font-bold text-[#063B2A] disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A4D33]"
        >
          <Bell aria-hidden="true" className="h-4 w-4" />
          {busy
            ? 'Memproses…'
            : subscription
              ? selectionChanged ? 'Perbarui wilayah' : 'Peringatan aktif'
              : 'Aktifkan peringatan'}
        </button>
        {subscription && (
          <button
            type="button"
            onClick={deactivate}
            disabled={busy}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#DCE5DE] bg-white px-4 text-xs font-semibold text-[#1F4F3D] disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A4D33]"
          >
            <BellOff aria-hidden="true" className="h-4 w-4" />
            Matikan peringatan
          </button>
        )}
      </div>

      {permission === 'unsupported' && !appleInstallRequired && (
        <p className="text-xs text-amber-900">
          Browser ini belum mendukung notifikasi web. Gunakan browser terbaru dengan notifikasi diizinkan.
        </p>
      )}
      {message && <p role="status" className="text-xs text-[#1F4F3D]">{message}</p>}
      {error && <p role="alert" className="text-xs text-red-800">{error}</p>}
    </section>
  )
}
