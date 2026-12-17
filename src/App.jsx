import { MapContainer, TileLayer } from 'react-leaflet'
import { ShieldAlert, Calendar, Info } from 'lucide-react'

function App() {
  // Titik tengah Provinsi Sumatera Utara
  const sumutCenter = [2.1154, 99.5451]

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-slate-50">
      {/* Header / Navbar */}
      <header className="h-16 bg-slate-900 text-white px-4 md:px-6 flex items-center justify-between shadow-md z-20 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="bg-orange-500 p-2 rounded-lg">
            <ShieldAlert className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-lg leading-tight tracking-tight">SiagaSumut</h1>
            <p className="text-[11px] text-slate-300 hidden sm:block">
              Peta Risiko Banjir &amp; Longsor Sumatera Utara
            </p>
          </div>
        </div>

        <nav className="flex items-center gap-2 sm:gap-4 text-sm font-medium">
          <button className="px-3 py-1.5 rounded-lg bg-slate-800 text-orange-400">
            Peta Risiko
          </button>
          <button className="px-3 py-1.5 rounded-lg hover:bg-slate-800 text-slate-200">
            Panduan
          </button>
          <button className="px-3 py-1.5 rounded-lg hover:bg-slate-800 text-slate-200 flex items-center gap-1">
            <Info className="w-4 h-4" />
            <span className="hidden sm:inline">Metode</span>
          </button>
        </nav>
      </header>

      {/* Area Peta Full-Screen */}
      <main className="relative flex-1 w-full">
        {/* Floating Control Bar (Tab Hari) */}
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[1000] bg-white/95 backdrop-blur px-2 py-1.5 rounded-full shadow-lg border border-slate-200 flex items-center gap-1">
          <Calendar className="w-4 h-4 text-slate-500 ml-2 mr-1 hidden sm:block" />
          <button className="px-3.5 py-1 rounded-full text-xs sm:text-sm font-semibold bg-slate-900 text-white">
            Hari Ini
          </button>
          <button className="px-3.5 py-1 rounded-full text-xs sm:text-sm font-medium text-slate-600 hover:bg-slate-100">
            Besok
          </button>
          <button className="px-3.5 py-1 rounded-full text-xs sm:text-sm font-medium text-slate-600 hover:bg-slate-100">
            Lusa
          </button>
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
      </main>
    </div>
  )
}

export default App