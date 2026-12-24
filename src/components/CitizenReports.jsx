import { useEffect, useRef, useState } from 'react'
import { MapContainer, Marker, TileLayer, GeoJSON, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import { AlertTriangle, LoaderCircle, LocateFixed, Send, X } from 'lucide-react'
import { REGIONS, REGIONS_BY_CODE } from '../data/regions'
import { createCitizenReport, getCitizenReports } from '../services/reportsApi'
import useSumutBoundaries from '../hooks/useSumutBoundaries'
import {
  findDetailedAreaAtCoordinates,
  findRegionAtCoordinates,
} from '../utils/regionLocation'
import {
  getReportDistricts,
  getReportLocationError,
  getReportVillages,
} from '../utils/reportLocation'
import { formatReportTime } from '../utils/reportTime'

const MAX_PHOTO_BYTES = 5 * 1024 * 1024
const reportPinIcon = L.divIcon({
  className: 'report-location-pin',
  html: '<span style="display:block;width:22px;height:22px;border:3px solid white;border-radius:50%;background:#c2410c;box-shadow:0 1px 5px #0f172a"></span>',
  iconSize: [28, 28],
  iconAnchor: [14, 14],
})

function MapPicker({ center, onPick, pin }) {
  const map = useMap()
  useEffect(() => {
    map.setView(center, Math.max(map.getZoom(), 7), { animate: false })
  }, [center, map])

  useMapEvents({
    click(event) {
      onPick(event.latlng.lat, event.latlng.lng)
    },
  })

  return pin ? (
    <Marker
      position={[pin.latitude, pin.longitude]}
      icon={reportPinIcon}
      draggable
      title="Geser pin lokasi kejadian"
      eventHandlers={{
        dragend(event) {
          const position = event.target.getLatLng()
          onPick(position.lat, position.lng)
        },
      }}
    />
  ) : null
}

export default function CitizenReports({
  regionCode,
  defaultLatitude,
  defaultLongitude,
  showAllReports = false,
  formOpen = false,
  onClose = () => {},
  onSubmitted = () => {},
}) {
  const initialRegion = REGIONS_BY_CODE.get(regionCode)
  const initialLatitude = Number.isFinite(defaultLatitude)
    ? defaultLatitude
    : initialRegion?.latitude ?? 2.1154
  const initialLongitude = Number.isFinite(defaultLongitude)
    ? defaultLongitude
    : initialRegion?.longitude ?? 99.5451
  const [selectedRegionCode, setSelectedRegionCode] = useState(regionCode || '')
  const [detailFeatures, setDetailFeatures] = useState([])
  const [loadedRegionCode, setLoadedRegionCode] = useState('')
  const [detailsError, setDetailsError] = useState('')
  const [selectedDistrictCode, setSelectedDistrictCode] = useState('')
  const [selectedDistrictName, setSelectedDistrictName] = useState('')
  const [selectedVillageCode, setSelectedVillageCode] = useState('')
  const [selectedVillageName, setSelectedVillageName] = useState('')
  const [mapCenter, setMapCenter] = useState([initialLatitude, initialLongitude])
  const [pin, setPin] = useState(null)
  const [locationMode, setLocationMode] = useState('manual')
  const [hazardType, setHazardType] = useState('flood')
  const [occurredAt, setOccurredAt] = useState(() => new Date().toISOString().slice(0, 16))
  const [locality, setLocality] = useState('')
  const [description, setDescription] = useState('')
  const [photo, setPhoto] = useState(null)
  const [error, setError] = useState('')
  const [locationMessage, setLocationMessage] = useState('')
  const [locating, setLocating] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [publicReports, setPublicReports] = useState([])
  const [reportsLoaded, setReportsLoaded] = useState(false)
  const [listError, setListError] = useState('')
  const photoInputRef = useRef(null)
  const reportListRequestId = useRef(0)
  const { data: boundaryData, loading: boundariesLoading, error: boundariesError } = useSumutBoundaries()
  const features = boundaryData?.features || []
  const selectedRegion = REGIONS_BY_CODE.get(selectedRegionCode)
  const detailsLoading = Boolean(
    selectedRegionCode && loadedRegionCode !== selectedRegionCode && !detailsError,
  )
  const currentDetailFeatures = loadedRegionCode === selectedRegionCode ? detailFeatures : []
  const districtOptions = getReportDistricts(currentDetailFeatures)
  const villageOptions = getReportVillages(currentDetailFeatures, selectedDistrictCode)
  const pinFeature = pin ? findRegionAtCoordinates(features, pin.latitude, pin.longitude) : null

  useEffect(() => {
    if (!formOpen) return undefined
    function closeOnEscape(event) {
      if (event.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [formOpen, onClose, submitting])

  useEffect(() => {
    let cancelled = false
    if (!showAllReports && !selectedRegionCode) return undefined

    const requestId = ++reportListRequestId.current
    getCitizenReports()
      .then((rows) => {
        if (!cancelled && requestId === reportListRequestId.current) {
          setPublicReports(showAllReports
            ? rows
            : rows.filter((row) => row.regionCode === selectedRegionCode))
          setListError('')
        }
      })
      .catch(() => {
        if (!cancelled && requestId === reportListRequestId.current) {
          setListError('Daftar laporan tidak dapat dimuat saat ini.')
        }
      })
      .finally(() => {
        if (!cancelled && requestId === reportListRequestId.current) setReportsLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [selectedRegionCode, showAllReports])

  useEffect(() => {
    if (!selectedRegionCode) return undefined

    const controller = new AbortController()
    fetch(`/data/sumut-big/${selectedRegionCode}.geojson`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json()
      })
      .then((data) => {
        if (!Array.isArray(data?.features)) throw new Error('Data batas wilayah tidak valid')
        if (!controller.signal.aborted) {
          setDetailFeatures(data.features)
          setLoadedRegionCode(selectedRegionCode)
        }
      })
      .catch((loadError) => {
        if (loadError.name !== 'AbortError' && !controller.signal.aborted) {
          setDetailFeatures([])
          setLoadedRegionCode(selectedRegionCode)
          setDetailsError('Data kecamatan/desa belum tersedia untuk wilayah ini. Laporan tetap dapat dikirim dengan kabupaten/kota saja.')
        }
      })
    return () => {
      controller.abort()
    }
  }, [selectedRegionCode])

  function choosePin(latitude, longitude) {
    setPin({ latitude, longitude })
    setError('')
    setLocationMessage('')
    setSelectedDistrictCode('')
    setSelectedDistrictName('')
    setSelectedVillageCode('')
    setSelectedVillageName('')
    const feature = findRegionAtCoordinates(features, latitude, longitude)
    if (feature?.properties?.CC_2) {
      setSelectedRegionCode(feature.properties.CC_2)
      setMapCenter([latitude, longitude])
    } else {
      setLocationMessage('Pin berada di luar batas Sumatera Utara. Geser pin ke dalam batas provinsi.')
    }
  }

  function changeRegion(nextRegionCode) {
    setSelectedRegionCode(nextRegionCode)
    setDetailsError('')
    setSelectedDistrictCode('')
    setSelectedDistrictName('')
    setSelectedVillageCode('')
    setSelectedVillageName('')
    setPin(null)
    setLocationMessage('Pilih titik di peta, atau isi alamat/patokan untuk memakai titik perkiraan wilayah.')
    const nextRegion = REGIONS_BY_CODE.get(nextRegionCode)
    if (nextRegion) setMapCenter([nextRegion.latitude, nextRegion.longitude])
  }

  function changeDistrict(nextDistrictCode) {
    const district = districtOptions.find((item) => item.code === nextDistrictCode)
    setSelectedDistrictCode(nextDistrictCode)
    setSelectedDistrictName(district?.name || '')
    setSelectedVillageCode('')
    setSelectedVillageName('')
  }

  function changeVillage(nextVillageCode) {
    const village = villageOptions.find((item) => item.code === nextVillageCode)
    setSelectedVillageCode(nextVillageCode)
    setSelectedVillageName(village?.name || '')
  }

  function useDeviceLocation() {
    setError('')
    setLocationMessage('')
    setLocationMode('device')
    if (!navigator.geolocation) {
      setLocationMode('manual')
      setLocationMessage('Perangkat ini tidak menyediakan lokasi otomatis. Gunakan opsi Pilih sendiri.')
      return
    }

    setLocating(true)
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
        const { latitude, longitude } = coords
        const regionFeature = findRegionAtCoordinates(features, latitude, longitude)
        setLocating(false)
        if (!regionFeature?.properties?.CC_2) {
          setLocationMode('manual')
          setLocationMessage('Lokasi perangkat tidak dapat dicocokkan ke kabupaten/kota Sumatera Utara. Gunakan opsi Pilih sendiri.')
          return
        }

        const nextRegionCode = regionFeature.properties.CC_2
        setPin({ latitude, longitude })
        setSelectedRegionCode(nextRegionCode)
        setDetailsError('')
        setSelectedDistrictCode('')
        setSelectedDistrictName('')
        setSelectedVillageCode('')
        setSelectedVillageName('')
        setMapCenter([latitude, longitude])
        try {
          const response = await fetch(`/data/sumut-big/${nextRegionCode}.geojson`)
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          const detailBoundaries = await response.json()
          if (!Array.isArray(detailBoundaries?.features)) {
            throw new Error('Data batas wilayah tidak valid')
          }
          const area = findDetailedAreaAtCoordinates(
            detailBoundaries.features,
            latitude,
            longitude,
          )
          const district = area?.properties?.NAME_3 || ''
          const village = area?.properties?.level === 'desa'
            ? area.properties.NAME_4 || ''
            : ''
          setSelectedDistrictCode(area?.properties?.PUM_KEC_CODE || '')
          setSelectedDistrictName(district)
          setSelectedVillageCode(area?.properties?.PUM_DESA_CODE || '')
          setSelectedVillageName(village)
          setLocationMessage(area
            ? [
              REGIONS_BY_CODE.get(nextRegionCode)?.name,
              district,
              village,
            ].filter(Boolean).join(' · ')
            : `${REGIONS_BY_CODE.get(nextRegionCode)?.name}; kecamatan/desa belum cocok, perkiraan koordinat ${latitude.toFixed(5)}, ${longitude.toFixed(5)}.`)
        } catch {
          setSelectedDistrictCode('')
          setSelectedDistrictName('')
          setSelectedVillageCode('')
          setSelectedVillageName('')
          setLocationMessage(
            `Koordinat ${latitude.toFixed(5)}, ${longitude.toFixed(5)} didapat di ${REGIONS_BY_CODE.get(nextRegionCode)?.name}; pencocokan kecamatan/desa belum tersedia. Anda dapat lanjut atau memilih sendiri.`,
          )
        }
      },
      (locationError) => {
        setLocating(false)
        setLocationMode('manual')
        if (locationError.code === 1) {
          setLocationMessage('Izin lokasi ditolak. Pilih sendiri lokasi kejadian untuk melanjutkan.')
        } else if (locationError.code === 3) {
          setLocationMessage('Pengambilan lokasi terlalu lama. Coba lagi atau pilih sendiri lokasi kejadian.')
        } else {
          setLocationMessage('Lokasi perangkat tidak tersedia. Pilih sendiri lokasi kejadian untuk melanjutkan.')
        }
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
    )
  }

  async function submitReport(event) {
    event.preventDefault()
    setError('')

    if (boundariesLoading || boundariesError || !boundaryData) {
      setError(boundariesError || 'Batas wilayah masih dimuat; coba kirim lagi sebentar.')
      return
    }
    if (!selectedRegionCode || !selectedRegion) {
      setError('Pilih kabupaten/kota laporan terlebih dahulu.')
      return
    }
    if (!occurredAt || Number.isNaN(new Date(occurredAt).getTime())) {
      setError('Pilih tanggal dan waktu kejadian.')
      return
    }
    if (description.trim().length < 10) {
      setError('Keterangan kejadian wajib diisi, minimal 10 karakter.')
      return
    }
    if (photo && photo.size > MAX_PHOTO_BYTES) {
      setError('Ukuran foto maksimal 5 MiB.')
      return
    }
    if (photo && !['image/jpeg', 'image/png'].includes(photo.type)) {
      setError('Format foto harus JPEG atau PNG.')
      return
    }

    const coordinates = pin || {
      latitude: selectedRegion.latitude,
      longitude: selectedRegion.longitude,
    }
    const locationError = getReportLocationError(
      features,
      selectedRegionCode,
      coordinates.latitude,
      coordinates.longitude,
    )
    if (locationError) {
      setError(locationError)
      return
    }

    const fullDescription = locality.trim()
      ? `Lokasi/patokan: ${locality.trim()}\nKeterangan: ${description.trim()}`
      : description.trim()
    if (fullDescription.length > 1000) {
      setError('Gabungan alamat/patokan dan keterangan maksimal 1000 karakter.')
      return
    }

    setSubmitting(true)
    try {
      const report = new FormData()
      report.set('regionCode', selectedRegionCode)
      report.set('hazardType', hazardType)
      report.set('occurredAt', new Date(occurredAt).toISOString())
      report.set('description', fullDescription)
      report.set('latitude', String(coordinates.latitude))
      report.set('longitude', String(coordinates.longitude))
      report.set('locationPrecision', pin ? 'exact' : 'approximate')
      if (selectedDistrictCode) {
        report.set('districtCode', selectedDistrictCode)
        report.set('districtName', selectedDistrictName)
      }
      if (selectedVillageCode) {
        report.set('villageCode', selectedVillageCode)
        report.set('villageName', selectedVillageName)
      }
      if (photo) report.set('photo', photo)
      const createdReport = await createCitizenReport(report)
      const visibleCreatedReport = {
        ...createdReport,
        regionName: createdReport.regionName || selectedRegion.name,
      }
      setPublicReports((current) => [
        visibleCreatedReport,
        ...current.filter((item) => item.id !== visibleCreatedReport.id),
      ])
      setReportsLoaded(true)
      setDescription('')
      setLocality('')
      setPhoto(null)
      if (photoInputRef.current) photoInputRef.current.value = ''
      setListError('')
      onSubmitted(visibleCreatedReport)
      const requestId = ++reportListRequestId.current
      getCitizenReports()
        .then((rows) => {
          if (requestId !== reportListRequestId.current) return
          setPublicReports(showAllReports
            ? rows
            : rows.filter((row) => row.regionCode === selectedRegionCode))
        })
        .catch(() => {
          if (requestId === reportListRequestId.current) {
            setListError('Laporan tersimpan, tetapi daftar belum dapat diperbarui. Muat ulang halaman untuk memastikan.')
          }
        })
        .finally(() => {
          if (requestId === reportListRequestId.current) setReportsLoaded(true)
        })
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Laporan gagal dikirim.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="space-y-4" aria-labelledby="citizen-reports-list-heading">
      {formOpen && (
        <div
          className="fixed inset-0 z-[2000] overflow-y-auto bg-slate-950/60 p-0 sm:p-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !submitting) onClose()
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="citizen-report-heading"
            className="mx-auto min-h-dvh max-w-2xl space-y-3 bg-white p-4 shadow-xl sm:min-h-0 sm:rounded-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="citizen-report-heading" className="text-lg font-bold text-slate-900">Laporkan kejadian</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Laporan berasal dari warga dan belum terverifikasi resmi. Jangan sertakan data pribadi.
                  Pin publik dibulatkan dua angka desimal agar lokasinya tetap perkiraan.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                aria-label="Tutup formulir laporan"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-60"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

          <form className="space-y-3" noValidate onSubmit={submitReport}>
        <label className="block text-xs font-semibold text-slate-700">
          Jenis kejadian
          <select
            value={hazardType}
            onChange={(event) => setHazardType(event.target.value)}
            className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
          >
            <option value="flood">Banjir</option>
            <option value="landslide">Longsor</option>
          </select>
        </label>

        <div>
          <p className="text-xs font-semibold text-slate-700">Lokasi kejadian</p>
          <div className="mt-1 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={useDeviceLocation}
              disabled={locating}
              aria-pressed={locationMode === 'device'}
              className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-semibold disabled:opacity-60 ${locationMode === 'device' ? 'border-orange-600 bg-orange-50 text-orange-900' : 'border-slate-300 text-slate-800'}`}
            >
              {locating ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <LocateFixed className="h-4 w-4" />}
              Gunakan lokasi saya
            </button>
            <button
              type="button"
              onClick={() => {
                setLocationMode('manual')
                setLocationMessage('')
              }}
              aria-pressed={locationMode === 'manual'}
              className={`min-h-11 rounded-lg border px-3 text-sm font-semibold ${locationMode === 'manual' ? 'border-orange-600 bg-orange-50 text-orange-900' : 'border-slate-300 text-slate-800'}`}
            >
              Pilih sendiri
            </button>
          </div>
          <p className="my-2 text-[11px] text-slate-600">
            Izin lokasi hanya diminta setelah opsi ini dipilih. Bila gagal, gunakan Pilih sendiri.
          </p>

          {locationMode === 'manual' ? (
            <div className="space-y-3">
              <label className="block text-xs font-semibold text-slate-700">
                Kabupaten/kota
                <select
                  value={selectedRegionCode}
                  onChange={(event) => changeRegion(event.target.value)}
                  className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
                  required
                >
                  <option value="" disabled>Pilih kabupaten/kota</option>
                  {REGIONS.map((region) => (
                    <option key={region.code} value={region.code}>{region.name}</option>
                  ))}
                </select>
              </label>
              {selectedRegionCode && (
                <>
                  <label className="block text-xs font-semibold text-slate-700">
                    Kecamatan
                    <select
                      value={selectedDistrictCode}
                      onChange={(event) => changeDistrict(event.target.value)}
                      disabled={detailsLoading || districtOptions.length === 0}
                      className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm disabled:bg-slate-100"
                    >
                      <option value="">Pilih kecamatan (opsional)</option>
                      {districtOptions.map((district) => (
                        <option key={district.code} value={district.code}>{district.name}</option>
                      ))}
                    </select>
                  </label>
                  {selectedDistrictCode && (
                    <label className="block text-xs font-semibold text-slate-700">
                      Desa/kelurahan
                      <select
                        value={selectedVillageCode}
                        onChange={(event) => changeVillage(event.target.value)}
                        disabled={detailsLoading || villageOptions.length === 0}
                        className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm disabled:bg-slate-100"
                      >
                        <option value="">Pilih desa/kelurahan (opsional)</option>
                        {villageOptions.map((village) => (
                          <option key={village.code} value={village.code}>{village.name}</option>
                        ))}
                      </select>
                    </label>
                  )}
                </>
              )}
              {detailsLoading && <p className="text-xs text-slate-600">Memuat kecamatan dan desa/kelurahan...</p>}
              {detailsError && <p className="text-xs text-amber-800" role="status">{detailsError}</p>}
              {!detailsLoading && selectedDistrictCode && villageOptions.length === 0 && !detailsError && (
                <p className="text-xs text-amber-800" role="status">
                  Data desa/kelurahan untuk kecamatan ini belum tersedia. Laporan tetap dapat dikirim dengan kabupaten/kota dan kecamatan.
                </p>
              )}
            </div>
          ) : (
            <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700" role="status">
              {selectedRegion?.name || 'Menunggu lokasi perangkat'}
              {selectedDistrictName && ` · ${selectedDistrictName}`}
              {selectedVillageName && ` · ${selectedVillageName}`}
              {pin && ` · ${pin.latitude.toFixed(5)}, ${pin.longitude.toFixed(5)}`}
            </p>
          )}

          {boundaryData && (
            <MapContainer
              center={mapCenter}
              zoom={7}
              className="z-0 h-52 w-full overflow-hidden rounded-lg border border-slate-300"
              zoomControl
              scrollWheelZoom={false}
              attributionControl
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> | Boundaries: <a href="https://www.geoboundaries.org/">geoBoundaries</a> (BPS, WFP, OCHA ROAP), CC BY 3.0 IGO'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <GeoJSON
                data={boundaryData}
                style={() => ({ color: '#475569', weight: 1, fillColor: '#fef3c7', fillOpacity: 0.18 })}
              />
              <MapPicker center={mapCenter} onPick={choosePin} pin={pin} />
            </MapContainer>
          )}
          {boundariesLoading && <p className="text-xs text-slate-600">Memuat peta batas Sumatera Utara...</p>}
          {boundariesError && <p className="text-xs text-red-700" role="alert">{boundariesError}</p>}
          <p className="mt-2 text-xs text-slate-700" aria-live="polite">
            {pinFeature
              ? `Pin berada di ${pinFeature.properties.NAME_2}.`
              : pin
                ? 'Pin belum berada di dalam batas kabupaten/kota Sumatera Utara.'
                : 'Belum ada pin. Jika alamat/patokan diisi, titik perwakilan kabupaten/kota dipakai sebagai perkiraan.'}
          </p>
          {pin && (
            <button
              type="button"
              onClick={() => {
                setPin(null)
                setLocationMessage('Pin dihapus. Isi alamat/patokan untuk memakai titik perkiraan wilayah.')
              }}
              className="mt-1 min-h-11 text-xs font-semibold text-blue-800 underline"
            >
              Hapus pin, gunakan alamat/patokan saja
            </button>
          )}
          {locationMessage && <p className="mt-1 text-xs text-amber-800" role="status">{locationMessage}</p>}
        </div>

        <label className="block text-xs font-semibold text-slate-700">
          Alamat atau patokan tambahan (opsional)
          <input
            type="text"
            value={locality}
            onChange={(event) => setLocality(event.target.value)}
            maxLength={200}
            placeholder="Contoh: dekat Pasar Stabat, Desa ..."
            className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
          />
          <span className="mt-1 block font-normal text-slate-500">
            Titik wilayah dipakai sebagai perkiraan bila Anda tidak memilih pin atau lokasi perangkat.
          </span>
        </label>

        <label className="block text-xs font-semibold text-slate-700">
          Waktu kejadian
          <input
            type="datetime-local"
            value={occurredAt}
            onChange={(event) => setOccurredAt(event.target.value)}
            className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
            required
          />
        </label>

        <label className="block text-xs font-semibold text-slate-700">
          Keterangan
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            minLength={10}
            maxLength={760}
            rows={3}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            required
          />
        </label>

        <label className="block text-xs font-semibold text-slate-700">
          Foto bukti JPEG/PNG, maksimal 5 MiB (opsional)
          <input
            ref={photoInputRef}
            type="file"
            accept="image/jpeg,image/png"
            onChange={(event) => setPhoto(event.target.files?.[0] || null)}
            className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <span className="mt-1 block font-normal text-slate-500">
            Foto dibersihkan dari metadata EXIF/lokasi lalu disimpan privat; tautan foto hanya berlaku 60 detik.
          </span>
        </label>

        <button
          type="submit"
          disabled={submitting || boundariesLoading || Boolean(boundariesError)}
          className="min-h-11 w-full rounded-lg bg-slate-900 px-3 text-sm font-bold text-white disabled:opacity-60"
        >
          <span className="inline-flex items-center justify-center gap-2">
            {submitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {submitting ? 'Mengirim...' : 'Kirim laporan'}
          </span>
        </button>
        {boundariesError && (
          <p className="text-xs text-red-700" role="status">
            Laporan tidak dapat dikirim sebelum peta batas dimuat agar lokasi tervalidasi.
          </p>
        )}
          </form>

          {error && (
            <p className="flex items-start gap-2 text-xs text-red-700" role="alert">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
            </p>
          )}
          </div>
        </div>
      )}
      {listError && <p className="text-xs text-amber-800" role="alert">{listError}</p>}

      <div className="space-y-2" aria-labelledby="citizen-reports-list-heading">
        <h4 id="citizen-reports-list-heading" className="text-sm font-bold text-slate-800">
          Laporan warga terbaru
        </h4>
        {(showAllReports || selectedRegionCode) && !reportsLoaded && (
          <p className="text-xs text-slate-600">Memuat laporan...</p>
        )}
        {reportsLoaded && !listError && publicReports.length === 0 && (
          <p className="rounded-lg border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-600">
            Belum ada laporan warga dalam tujuh hari terakhir. Tekan “Kirim laporan” untuk menyampaikan kejadian.
          </p>
        )}
        {publicReports.map((report) => (
            <article key={report.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <p className="text-xs font-bold text-slate-800">
                {report.hazardType === 'flood' ? 'Banjir' : 'Longsor'} · {report.regionName || report.regionCode}
              </p>
              {(report.districtName || report.villageName) && (
                <p className="mt-1 text-xs text-slate-700">
                  {[report.districtName, report.villageName].filter(Boolean).join(' · ')}
                </p>
              )}
              {report.locationPrecision === 'approximate' && (
                <p className="mt-1 text-[11px] font-semibold text-amber-800">Lokasi perkiraan wilayah</p>
              )}
              <time className="mt-1 block text-[11px] text-slate-500" dateTime={report.createdAt}>
                Dilaporkan {formatReportTime(report.createdAt)}
              </time>
              <p className="mt-1 whitespace-pre-wrap text-xs text-slate-600">{report.description}</p>
              {report.photoUrl && (
                <img
                  src={report.photoUrl}
                  alt="Foto pada laporan warga; isi laporan belum terverifikasi resmi"
                  className="mt-2 max-h-48 w-full rounded-lg object-contain"
                  referrerPolicy="no-referrer"
                />
              )}
            </article>
        ))}
      </div>
    </section>
  )
}
