import { useState, useEffect, useMemo, useCallback } from 'react'
import { MapContainer, TileLayer, GeoJSON, ZoomControl, useMap } from 'react-leaflet'
import L from 'leaflet'
import { Calendar, LocateFixed, Search } from 'lucide-react'
import { getRiskMeta } from '../utils/riskHelpers'
import { formatGeoName } from '../data/mockRiskData'
import { REGIONS } from '../data/regions'
import { getRegionForecastRisk } from '../data/forecastRiskData'
import { getForecastState } from '../utils/forecastState'
import { getRisks } from '../services/riskApi'
import RegionDetailPanel from '../components/RegionDetailPanel'

function getJakartaDate(offset = 0) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  const date = new Date(`${values.year}-${values.month}-${values.day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

function formatForecastDate(value) {
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(`${value}T00:00:00+07:00`))
}

function formatGeneratedAt(value) {
  if (!value) return null
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(value))
}

function MapViewportController({ geoData, targetFeature }) {
  const map = useMap()
  useEffect(() => {
    const feature = targetFeature || geoData
    if (!feature) return

    const bounds = L.geoJSON(feature).getBounds()
    if (bounds.isValid()) {
      map.fitBounds(bounds, {
        padding: targetFeature ? [50, 50] : [36, 36],
        maxZoom: targetFeature ? 10 : 9,
        animate: false,
      })
    }
  }, [geoData, targetFeature, map])
  return null
}

const sumutBounds = L.latLngBounds(
  L.latLng(-1.2, 96.5),
  L.latLng(5, 101)
)

export default function HomePage() {
  const sumutCenter = [2.1154, 99.5451]
  const [geoData, setGeoData] = useState(null)
  const [geoLoading, setGeoLoading] = useState(true)
  const [geoLoadError, setGeoLoadError] = useState(null)
  const [geoRetryCount, setGeoRetryCount] = useState(0)
  const [selectedDay, setSelectedDay] = useState(0)
  const [hazardType, setHazardType] = useState('all')
  const [selectedFeature, setSelectedFeature] = useState(null)
  const [riskForecasts, setRiskForecasts] = useState([])
  const [riskApiLoading, setRiskApiLoading] = useState(true)
  const [riskApiError, setRiskApiError] = useState(null)
  const [riskRetryCount, setRiskRetryCount] = useState(0)

  const today = getJakartaDate()
  const dayTabs = useMemo(
    () => [
      { id: 0, label: 'Hari Ini', date: today },
      { id: 1, label: 'Besok', date: getJakartaDate(1) },
      { id: 2, label: 'Lusa', date: getJakartaDate(2) },
    ],
    [today],
  )

  useEffect(() => {
    const controller = new AbortController()
    let cancelled = false

    fetch('/data/sumut-kabkota.geojson', { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .then((data) => {
        if (!cancelled) setGeoData(data)
      })
      .catch((error) => {
        if (!cancelled && error.name !== 'AbortError') {
          setGeoLoadError('Batas wilayah gagal dimuat.')
        }
      })
      .finally(() => {
        if (!cancelled) setGeoLoading(false)
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [geoRetryCount])

  useEffect(() => {
    const controller = new AbortController()
    let cancelled = false

    getRisks({ signal: controller.signal })
      .then((records) => {
        if (cancelled) return
        setRiskForecasts(records)
        setRiskApiError(null)
        setRiskApiLoading(false)
      })
      .catch((error) => {
        if (cancelled) return
        setRiskApiError(error.message)
        setRiskApiLoading(false)
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [riskRetryCount])

  const retryRiskRequest = () => {
    setRiskApiLoading(true)
    setRiskApiError(null)
    setRiskRetryCount((count) => count + 1)
  }

  const retryGeoJson = () => {
    setGeoLoading(true)
    setGeoLoadError(null)
    setGeoRetryCount((count) => count + 1)
  }

  const regionOptions = useMemo(() => {
    const features = geoData?.features || REGIONS.map((region) => ({
      type: 'Feature',
      properties: {
        CC_2: region.code,
        NAME_2: region.boundaryName,
        TYPE_2: region.type,
      },
      geometry: {
        type: 'Point',
        coordinates: [region.longitude, region.latitude],
      },
    }))
    return [...features]
      .map((f) => ({
        code: f.properties?.CC_2,
        name: formatGeoName(f.properties),
        feature: f,
      }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [geoData])

  const getScoreByFilter = useCallback((riskObj) => {
    if (hazardType === 'flood') return riskObj.floodScore
    if (hazardType === 'landslide') return riskObj.landslideScore
    return riskObj.overallScore
  }, [hazardType])

  const styleFeature = (feature) => {
    const risk = getRegionForecastRisk(
      riskForecasts,
      feature,
      dayTabs[selectedDay].date,
      hazardType,
      selectedDay,
    )
    const score = getScoreByFilter(risk)
    const { color } = getRiskMeta(score)
    const isSelected =
      selectedFeature &&
      selectedFeature.properties?.CC_2 === feature.properties?.CC_2

    return {
      fillColor: color,
      weight: isSelected ? 3 : 1.2,
      opacity: 1,
      color: isSelected ? '#0f172a' : '#ffffff',
      fillOpacity: isSelected ? 0.88 : 0.72,
    }
  }

  const onEachFeature = (feature, layer) => {
    const risk = getRegionForecastRisk(
      riskForecasts,
      feature,
      dayTabs[selectedDay].date,
      hazardType,
      selectedDay,
    )
    const score = getScoreByFilter(risk)
    const { level } = getRiskMeta(score)

    layer.bindTooltip(
      `<div style="font-family:sans-serif;font-size:12px;">
        <strong>${risk.name}</strong><br/>
        Risiko: <b>${level}</b> (${score}/100)
      </div>`,
      { sticky: true }
    )

    layer.on({
      click: () => setSelectedFeature(feature),
      mouseover: (e) => {
        e.target.setStyle({ weight: 2.5, fillOpacity: 0.9 })
      },
      mouseout: (e) => {
        e.target.setStyle(styleFeature(feature))
      },
    })
  }

  const selectedRiskData = useMemo(() => {
    if (!selectedFeature) return null
    return getRegionForecastRisk(
      riskForecasts,
      selectedFeature,
      dayTabs[selectedDay].date,
      hazardType,
      selectedDay,
    )
  }, [selectedFeature, selectedDay, riskForecasts, hazardType, dayTabs])

  const topRisks = useMemo(
    () => regionOptions
      .map((region) => ({
        ...region,
        risk: getRegionForecastRisk(
          riskForecasts,
          region.feature,
          dayTabs[selectedDay].date,
          hazardType,
          selectedDay,
        ),
      }))
      .sort((left, right) => getScoreByFilter(right.risk) - getScoreByFilter(left.risk))
      .slice(0, 5),
    [regionOptions, riskForecasts, selectedDay, hazardType, dayTabs, getScoreByFilter],
  )

  const riskTrend = useMemo(() => {
    if (!selectedFeature) return []
    return dayTabs.map((day) => ({
      ...day,
      risk: getRegionForecastRisk(
        riskForecasts,
        selectedFeature,
        day.date,
        hazardType,
        day.id,
      ),
    }))
  }, [selectedFeature, dayTabs, riskForecasts, hazardType])

  const selectedDayLabel = dayTabs.find((d) => d.id === selectedDay)?.label || 'Hari Ini'
  const selectedDateRisks = riskForecasts.filter(
    (risk) => risk.forecastDate === dayTabs[selectedDay].date,
  )
  const expectedRegionCodes = useMemo(() => REGIONS.map((region) => region.code), [])
  const forecastState = getForecastState(
    selectedDateRisks,
    expectedRegionCodes,
    riskApiLoading,
    riskApiError,
  )
  const dataModeLabel = {
    loading: 'Memuat data prakiraan…',
    live: 'Live · formula-v1 · Open-Meteo',
    fallback: 'Fallback tersimpan · periksa waktu pembaruan',
    partial: 'Data parsial · wilayah tanpa pasangan lengkap memakai simulasi',
    empty: 'Simulasi · API belum menyediakan prakiraan untuk tanggal ini',
    error: 'Error API · peta menampilkan simulasi lokal',
    simulation: 'Simulasi · angka bukan prakiraan aktual',
  }[forecastState]
  const latestGeneratedAt = selectedDateRisks
    .map((risk) => risk.generatedAt)
    .filter(Boolean)
    .sort((left, right) => new Date(right).getTime() - new Date(left).getTime())[0]
  const updatedAtLabel = formatGeneratedAt(latestGeneratedAt)
  const selectedStatusLabel = forecastState === 'live'
    ? 'Live'
    : forecastState === 'fallback'
      ? 'Fallback'
      : forecastState === 'error'
        ? 'Error · simulasi'
        : forecastState === 'loading'
          ? 'Memuat'
          : forecastState === 'partial'
            ? 'Parsial · simulasi'
            : 'Simulasi'

  return (
    <div className="relative flex-1 w-full h-full overflow-hidden">
      {geoLoadError && (
        <div
          className="absolute top-40 left-4 right-4 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-[1200] bg-red-50 text-red-900 border border-red-300 p-3 rounded-xl shadow-lg text-xs sm:text-sm"
          role="alert"
        >
          <p>{geoLoadError} Data skor tetap bisa dibaca, tetapi peta wilayah belum tersedia.</p>
          <button
            type="button"
            onClick={retryGeoJson}
            className="mt-2 min-h-11 px-3 rounded-lg bg-red-800 text-white font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
          >
            Coba muat peta lagi
          </button>
        </div>
      )}
      {geoLoading && !geoData && (
        <div
          className="absolute top-40 left-4 right-4 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-[1200] bg-white/95 text-slate-800 border border-slate-200 px-4 py-3 rounded-xl shadow-lg text-xs sm:text-sm"
          role="status"
          aria-live="polite"
        >
          Memuat batas wilayah…
        </div>
      )}

      {/* Floating Control Bar */}
      <div className="absolute top-3 left-3 right-3 sm:top-4 sm:left-4 sm:right-auto z-[1000] flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2 pointer-events-none">
        {/* Search Wilayah */}
        <div className="pointer-events-auto relative bg-white/95 backdrop-blur rounded-full shadow-lg border border-slate-200 flex items-center px-3 w-full min-h-11 sm:w-64">
          <Search className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
          <select
            className="bg-transparent text-xs sm:text-sm text-slate-700 font-medium w-full min-h-11 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
            value={selectedFeature?.properties?.CC_2 || ''}
            aria-label="Cari kabupaten atau kota"
            onChange={(e) => {
              const found = regionOptions.find((r) => r.code === e.target.value)
              if (found) setSelectedFeature(found.feature)
            }}
          >
            <option value="">Cari Kabupaten / Kota...</option>
            {regionOptions.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => setSelectedFeature(null)}
          className="pointer-events-auto bg-white/95 backdrop-blur px-3 min-h-11 rounded-full shadow-lg border border-slate-200 flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
          aria-label="Kembali ke tampilan Sumatera Utara"
          title="Kembali ke tampilan Sumatera Utara"
        >
          <LocateFixed className="w-4 h-4" />
          <span>Reset peta</span>
        </button>

        {/* Tab Hari */}
        <div
          className="pointer-events-auto bg-white/95 backdrop-blur px-1.5 rounded-full shadow-lg border border-slate-200 flex items-center gap-1"
          role="group"
          aria-label="Pilih tanggal prakiraan"
        >
          <Calendar className="w-4 h-4 text-slate-500 ml-2 mr-1 hidden sm:block" />
          {dayTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSelectedDay(tab.id)}
              aria-pressed={selectedDay === tab.id}
              aria-label={`Tampilkan ${tab.label}, ${tab.date}`}
              className={`px-3 min-h-11 rounded-full text-xs sm:text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 ${
                selectedDay === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span className="block">{tab.label}</span>
              <span className="block text-[10px] font-medium opacity-80">{formatForecastDate(tab.date)}</span>
            </button>
          ))}
        </div>

        {/* Filter Jenis Bencana */}
        <div
          className="pointer-events-auto bg-white/95 backdrop-blur px-1.5 rounded-full shadow-lg border border-slate-200 flex items-center gap-1"
          role="group"
          aria-label="Filter jenis risiko"
        >
          {[
            { id: 'all', label: 'Risiko Tertinggi' },
            { id: 'flood', label: 'Banjir' },
            { id: 'landslide', label: 'Longsor' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setHazardType(item.id)}
              aria-pressed={hazardType === item.id}
              className={`px-3 min-h-11 rounded-full text-xs sm:text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 ${
                hazardType === item.id
                  ? 'bg-orange-500 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Legenda Warna */}
      <div
        className="absolute bottom-3 left-3 sm:bottom-5 sm:left-4 z-[1000] bg-white/95 backdrop-blur p-3 rounded-xl shadow-lg border border-slate-200 text-xs max-w-[min(16rem,calc(100vw-1.5rem))]"
        aria-label="Status dan legenda risiko"
      >
        <p className="font-bold text-slate-800 mb-1.5">Tingkat Risiko</p>
        <div className="space-y-1">
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-green-500 inline-block" /> Rendah (0–25)</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-yellow-500 inline-block" /> Sedang (26–50)</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-orange-500 inline-block" /> Tinggi (51–75)</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-red-600 inline-block" /> Sangat Tinggi (76–100)</div>
        </div>
        <div className="mt-2 pt-1.5 border-t border-slate-100" role="status" aria-live="polite">
          <p className="font-bold text-amber-900">{selectedStatusLabel}</p>
          <p className="text-[10px] text-slate-700">{dataModeLabel}</p>
          {updatedAtLabel && (
            <p className="text-[10px] text-slate-600">Diperbarui {updatedAtLabel} WIB</p>
          )}
          {forecastState === 'error' && (
            <div className="mt-1.5" role="alert">
              <p className="text-[10px] text-red-800">{riskApiError}</p>
              <button
                type="button"
                onClick={retryRiskRequest}
                className="mt-1 min-h-11 px-2 rounded-md bg-slate-900 text-white text-[10px] font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
              >
                Coba lagi
              </button>
            </div>
          )}
          {forecastState === 'empty' && (
            <p className="text-[10px] text-slate-600 mt-1">
              Tidak ada skor API untuk tanggal ini; nilai peta adalah simulasi.
            </p>
          )}
        </div>
      </div>

      {!selectedFeature && (
        <div className="absolute top-[15.5rem] left-3 right-3 sm:top-20 sm:left-auto sm:right-4 z-[1000] sm:w-64 max-h-[34vh] overflow-y-auto bg-white/95 backdrop-blur p-3 rounded-xl shadow-lg border border-slate-200 text-xs">
          <p className="font-bold text-slate-800 mb-2">
            5 Wilayah Risiko Tertinggi · {dayTabs[selectedDay].label}
          </p>
          {forecastState !== 'live' && forecastState !== 'fallback' && !riskApiLoading && (
            <p className="text-[10px] text-amber-800 mb-2">
              Peringkat di bawah memakai nilai simulasi, bukan prakiraan.
            </p>
          )}
          {riskApiLoading ? (
            <p className="text-slate-500" role="status">Memuat daftar wilayah...</p>
          ) : (
            <ol className="space-y-1" aria-label="Lima wilayah dengan skor tertinggi">
              {topRisks.map((item) => {
                const score = getScoreByFilter(item.risk)
                return (
                  <li key={item.code}>
                    <button
                      type="button"
                      onClick={() => setSelectedFeature(item.feature)}
                      aria-label={`${item.name}, ${getRiskMeta(score).level}, skor ${score} dari 100`}
                      className="w-full min-h-11 flex items-center justify-between gap-2 text-left hover:text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500"
                    >
                      <span className="truncate">{item.name}</span>
                      <span className="font-bold shrink-0 text-right">
                        {getRiskMeta(score).level} · {score}/100
                      </span>
                    </button>
                  </li>
                )
              })}
            </ol>
          )}
          {!riskApiLoading && regionOptions.length > 0 && (
            <details className="mt-2 border-t border-slate-200 pt-2">
              <summary className="min-h-11 flex items-center cursor-pointer font-semibold text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500">
                Pilih dari semua 33 wilayah
              </summary>
              <ul className="max-h-48 overflow-y-auto divide-y divide-slate-100" aria-label="Daftar 33 kabupaten dan kota">
                {regionOptions.map((region) => {
                  const score = getScoreByFilter(getRegionForecastRisk(
                    riskForecasts,
                    region.feature,
                    dayTabs[selectedDay].date,
                    hazardType,
                    selectedDay,
                  ))
                  return (
                    <li key={region.code}>
                      <button
                        type="button"
                        onClick={() => setSelectedFeature(region.feature)}
                        aria-label={`Pilih ${region.name}, ${getRiskMeta(score).level}, skor ${score} dari 100`}
                        className="w-full min-h-11 flex items-center justify-between gap-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500"
                      >
                        <span>{region.name}</span>
                        <span className="font-semibold shrink-0">{getRiskMeta(score).level} · {score}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </details>
          )}
        </div>
      )}

      {/* Panel Detail Wilayah */}
      <RegionDetailPanel
        regionData={selectedRiskData}
        dayLabel={selectedDayLabel}
        hazardType={hazardType}
        trendData={riskTrend}
        onClose={() => setSelectedFeature(null)}
      />

      {/* Peta Leaflet */}
      <MapContainer
        center={sumutCenter}
        zoom={7}
        className="h-full w-full z-10"
        zoomControl={false}
        zoomAnimation={false}
        minZoom={6}
        maxZoom={12}
        maxBounds={sumutBounds}
        maxBoundsViscosity={0.85}
      >
        <ZoomControl position="bottomright" />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> | Boundaries: <a href="https://www.geoboundaries.org/">geoBoundaries</a> (BPS, WFP, OCHA ROAP), CC BY 3.0 IGO'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {geoData && (
          <GeoJSON
            key={`${selectedDay}-${hazardType}-${riskForecasts.length}-${selectedFeature?.properties?.CC_2 || 'none'}`}
            data={geoData}
            style={styleFeature}
            onEachFeature={onEachFeature}
          />
        )}
        <MapViewportController geoData={geoData} targetFeature={selectedFeature} />
      </MapContainer>
    </div>
  )
}