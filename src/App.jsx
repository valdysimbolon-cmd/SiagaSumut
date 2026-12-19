import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, NavLink } from 'react-router-dom'
import { ShieldAlert, Map, BookOpen, Info } from 'lucide-react'
import HomePage from './pages/HomePage'

const MitigationPage = lazy(() => import('./pages/MitigationPage'))
const MethodPage = lazy(() => import('./pages/MethodPage'))

function PageLoading() {
  return (
    <main className="flex-1 flex items-center justify-center bg-slate-50 text-sm text-slate-600">
      Memuat halaman...
    </main>
  )
}

function App() {
  const navClass = ({ isActive }) =>
    `px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition ${
      isActive
        ? 'bg-slate-800 text-orange-400 font-semibold'
        : 'text-slate-200 hover:bg-slate-800'
    }`

  return (
    <BrowserRouter>
      <div className="flex flex-col h-screen w-screen overflow-hidden bg-slate-50">
        {/* Header */}
        <header className="h-16 bg-slate-900 text-white px-4 md:px-6 flex items-center justify-between shadow-md z-20 shrink-0">
          <NavLink to="/" className="flex items-center gap-2.5">
            <div className="bg-orange-500 p-2 rounded-lg">
              <ShieldAlert className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-lg leading-tight tracking-tight">SiagaSumut</h1>
              <p className="text-[11px] text-slate-300 hidden sm:block">
                Peta Risiko Banjir &amp; Longsor Sumatera Utara
              </p>
            </div>
          </NavLink>

          <nav className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm">
            <NavLink to="/" className={navClass}>
              <Map className="w-4 h-4" />
              <span>Peta</span>
            </NavLink>
            <NavLink to="/panduan" className={navClass}>
              <BookOpen className="w-4 h-4" />
              <span>Panduan</span>
            </NavLink>
            <NavLink to="/metode" className={navClass}>
              <Info className="w-4 h-4" />
              <span>Metode</span>
            </NavLink>
          </nav>
        </header>

        {/* Konten Halaman */}
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route
            path="/panduan"
            element={
              <Suspense fallback={<PageLoading />}>
                <MitigationPage />
              </Suspense>
            }
          />
          <Route
            path="/metode"
            element={
              <Suspense fallback={<PageLoading />}>
                <MethodPage />
              </Suspense>
            }
          />
        </Routes>
      </div>
    </BrowserRouter>
  )
}

export default App