import { useState, useEffect, useMemo, useCallback } from 'react'
import { MapContainer, TileLayer, GeoJSON, ZoomControl, useMap } from 'react-leaflet'
import L from 'leaflet'
import { Calendar, LocateFixed, Search } from 'lucide-react'
import { getRiskMeta } from '../utils/riskHelpers'
import { formatGeoName } from '../data/mockRiskData'
import { getRegionForecastRisk } from '../data/forecastRiskData'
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
  const [loadError, setLoadError] = useState(false)
  const [selectedDay, setSelectedDay] = useState(0)
  const [hazardType, setHazardType] = useState('all')
  const [selectedFeature, setSelectedFeature] = useState(null)
  const [riskForecasts, setRiskForecasts] = useState([])
  const [riskApiLoading, setRiskApiLoading] = useState(true)
  const [riskApiError, setRiskApiError] = useState(null)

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

    fetch('/data/sumut-kabkota.geojson')
      .then((res) => {
        if (!res.ok) throw new Error('GeoJSON belum ditemukan')
        return res.json()
      })
      .then((data) => setGeoData(data))
      .catch(() => setLoadError(true))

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
  }, [])

  const regionOptions = useMemo(() => {
    if (!geoData?.features) return []
    return [...geoData.features]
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
  const hasCompleteForecastSet = selectedDateRisks.length === 66
  const hasLiveForecasts = hasCompleteForecastSet
    && selectedDateRisks.every((risk) => risk.dataStatus === 'live')
  const hasFallbackForecasts = hasCompleteForecastSet
    && selectedDateRisks.some((risk) => risk.dataStatus === 'fallback')
  const hasPartialForecasts = selectedDateRisks.length > 0 && !hasCompleteForecastSet
  const dataModeLabel = hasLiveForecasts
    ? 'SKOR FORMULA • Open-Meteo, bukan peringatan resmi'
    : hasFallbackForecasts
      ? 'FALLBACK TERSIMPAN • Periksa waktu pembaruan'
      : hasPartialForecasts
        ? 'DATA API PARSIAL • Wilayah tanpa skor memakai simulasi'
        : 'MODE SIMULASI • Angka bukan prakiraan aktual'

  return (
    <div className="relative flex-1 w-full h-full overflow-hidden">
      {loadError && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-[1200] bg-red-600 text-white px-4 py-2 rounded-xl shadow-lg text-xs sm:text-sm">
          File <code>public/data/sumut-kabkota.geojson</code> belum ditemukan. Pastikan hasil export Mapshaper sudah disimpan di sana.
        </div>
      )}

      {/* Floating Control Bar */}
      <div className="absolute top-4 left-4 right-4 md:right-auto z-[1000] flex flex-col sm:flex-row flex-wrap items-start sm:items-center gap-2 pointer-events-none">
        {/* Search Wilayah */}
        <div className="pointer-events-auto relative bg-white/95 backdrop-blur rounded-full shadow-lg border border-slate-200 flex items-center px-3 py-1.5 w-full sm:w-60">
          <Search className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
          <select
            className="bg-transparent text-xs sm:text-sm text-slate-700 font-medium w-full focus:outline-none cursor-pointer"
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
          className="pointer-events-auto bg-white/95 backdrop-blur px-3 py-2 rounded-full shadow-lg border border-slate-200 flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
          aria-label="Kembali ke tampilan Sumatera Utara"
          title="Kembali ke tampilan Sumatera Utara"
        >
          <LocateFixed className="w-4 h-4" />
          <span>Reset peta</span>
        </button>

        {/* Tab Hari */}
        <div className="pointer-events-auto bg-white/95 backdrop-blur px-1.5 py-1 rounded-full shadow-lg border border-slate-200 flex items-center gap-1">
          <Calendar className="w-4 h-4 text-slate-500 ml-2 mr-1 hidden sm:block" />
          {dayTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSelectedDay(tab.id)}
              aria-pressed={selectedDay === tab.id}
              aria-label={`Tampilkan ${tab.label}, ${tab.date}`}
              className={`px-3 py-1 rounded-full text-xs sm:text-sm font-semibold transition ${
                selectedDay === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Filter Jenis Bencana */}
        <div className="pointer-events-auto bg-white/95 backdrop-blur px-1.5 py-1 rounded-full shadow-lg border border-slate-200 flex items-center gap-1">
          {[
            { id: 'all', label: 'Risiko Tertinggi' },
            { id: 'flood', label: 'Banjir' },
            { id: 'landslide', label: 'Longsor' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setHazardType(item.id)}
              aria-pressed={hazardType === item.id}
              className={`px-3 py-1 rounded-full text-xs sm:text-sm font-semibold transition ${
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
      <div className="absolute bottom-5 left-4 z-[1000] bg-white/95 backdrop-blur p-3 rounded-xl shadow-lg border border-slate-200 text-xs max-w-[210px]">
        <p className="font-bold text-slate-800 mb-1.5">Tingkat Risiko</p>
        <div className="space-y-1">
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-green-500 inline-block" /> Rendah (0–25)</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-yellow-500 inline-block" /> Sedang (26–50)</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-orange-500 inline-block" /> Tinggi (51–75)</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-red-600 inline-block" /> Sangat Tinggi (76–100)</div>
        </div>
        <p className="text-[10px] text-amber-800 mt-2 pt-1.5 border-t border-slate-100">
          {dataModeLabel}
        </p>
        {riskApiError && (
          <p className="text-[10px] text-red-700 mt-1">
            API tidak tersedia; peta memakai simulasi lokal.
          </p>
        )}
        {riskApiLoading && (
          <p className="text-[10px] text-slate-500 mt-1">
            Memuat prakiraan API...
          </p>
        )}
        {!riskApiLoading && !riskApiError && riskForecasts.length === 0 && (
          <p className="text-[10px] text-slate-500 mt-1">
            Belum ada hasil API; skor contoh tetap berlabel simulasi.
          </p>
        )}
      </div>

      {!selectedFeature && (
        <div className="absolute top-36 sm:top-20 right-4 z-[1000] w-56 bg-white/95 backdrop-blur p-3 rounded-xl shadow-lg border border-slate-200 text-xs">
          <p className="font-bold text-slate-800 mb-2">5 Skor Tertinggi · {dayTabs[selectedDay].label}</p>
          {riskApiLoading ? (
            <p className="text-slate-500" role="status">Memuat daftar wilayah...</p>
          ) : (
            <ol className="space-y-1.5" aria-label="Lima wilayah dengan skor tertinggi">
              {topRisks.map((item) => {
                const score = getScoreByFilter(item.risk)
                return (
                  <li key={item.code}>
                    <button
                      type="button"
                      onClick={() => setSelectedFeature(item.feature)}
                      className="w-full flex items-center justify-between gap-2 text-left hover:text-slate-950"
                    >
                      <span className="truncate">{item.name}</span>
                      <span className="font-bold shrink-0" style={{ color: getRiskMeta(score).color }}>
                        {score}/100
                      </span>
                    </button>
                  </li>
                )
              })}
            </ol>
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