import { useState } from 'react'
import { MapContainer, TileLayer } from 'react-leaflet'
import { Calendar } from 'lucide-react'

export default function HomePage() {
  const sumutCenter = [2.1154, 99.5451]
  const [selectedDay, setSelectedDay] = useState(0) // 0: Hari Ini, 1: Besok, 2: Lusa
  const [hazardType, setHazardType] = useState('all') // 'all' | 'flood' | 'landslide'

  const dayTabs = [
    { id: 0, label: 'Hari Ini' },
    { id: 1, label: 'Besok' },
    { id: 2, label: 'Lusa' },
  ]

  return (
    <div className="relative flex-1 w-full h-full">
      {/* Floating Control Bar */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[1000] flex flex-wrap justify-center gap-2 w-[92%] max-w-xl pointer-events-none">
        {/* Tab Hari */}
        <div className="pointer-events-auto bg-white/95 backdrop-blur px-2 py-1.5 rounded-full shadow-lg border border-slate-200 flex items-center gap-1">
          <Calendar className="w-4 h-4 text-slate-500 ml-2 mr-1 hidden sm:block" />
          {dayTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSelectedDay(tab.id)}
              className={`px-3.5 py-1 rounded-full text-xs sm:text-sm font-semibold transition ${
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
        <div className="pointer-events-auto bg-white/95 backdrop-blur px-2 py-1.5 rounded-full shadow-lg border border-slate-200 flex items-center gap-1">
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

      {/* Legenda Warna (Pojok Kiri Bawah) */}
      <div className="absolute bottom-5 left-4 z-[1000] bg-white/95 backdrop-blur p-3 rounded-xl shadow-lg border border-slate-200 text-xs">
        <p className="font-bold text-slate-800 mb-1.5">Tingkat Risiko</p>
        <div className="space-y-1">
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-green-500 inline-block" /> Rendah (0–25)</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-yellow-500 inline-block" /> Sedang (26–50)</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-orange-500 inline-block" /> Tinggi (51–75)</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-red-600 inline-block" /> Sangat Tinggi (76–100)</div>
        </div>
      </div>

      {/* Peta Leaflet */}
      <MapContainer
        center={sumutCenter}
        zoom={7}
        className="h-full w-full z-10"
        zoomControl={false}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
      </MapContainer>
    </div>
  )
}