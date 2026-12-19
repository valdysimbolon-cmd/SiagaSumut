import { useState, useEffect, useMemo } from 'react'
import { MapContainer, TileLayer, GeoJSON, ZoomControl, useMap } from 'react-leaflet'
import L from 'leaflet'
import { Calendar, LocateFixed, Search } from 'lucide-react'
import { getRiskMeta } from '../utils/riskHelpers'
import { getRegionRisk, formatGeoName } from '../data/mockRiskData'
import RegionDetailPanel from '../components/RegionDetailPanel'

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

  const dayTabs = [
    { id: 0, label: 'Hari Ini' },
    { id: 1, label: 'Besok' },
    { id: 2, label: 'Lusa' },
  ]

  useEffect(() => {
    fetch('/data/sumut-kabkota.geojson')
      .then((res) => {
        if (!res.ok) throw new Error('GeoJSON belum ditemukan')
        return res.json()
      })
      .then((data) => setGeoData(data))
      .catch(() => setLoadError(true))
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

  const getScoreByFilter = (riskObj) => {
    if (hazardType === 'flood') return riskObj.floodScore
    if (hazardType === 'landslide') return riskObj.landslideScore
    return riskObj.overallScore
  }

  const styleFeature = (feature) => {
    const risk = getRegionRisk(feature.properties, selectedDay)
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
    const risk = getRegionRisk(feature.properties, selectedDay)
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
    return getRegionRisk(selectedFeature.properties, selectedDay)
  }, [selectedFeature, selectedDay])

  const selectedDayLabel = dayTabs.find((d) => d.id === selectedDay)?.label || 'Hari Ini'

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
            { id: 'all', label: 'Semua' },
            { id: 'flood', label: 'Banjir' },
            { id: 'landslide', label: 'Longsor' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setHazardType(item.id)}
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
          MODE SIMULASI • Angka bukan prakiraan aktual
        </p>
      </div>

      {/* Panel Detail Wilayah */}
      <RegionDetailPanel
        regionData={selectedRiskData}
        dayLabel={selectedDayLabel}
        hazardType={hazardType}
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
            key={`${selectedDay}-${hazardType}-${selectedFeature?.properties?.CC_2 || 'none'}`}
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