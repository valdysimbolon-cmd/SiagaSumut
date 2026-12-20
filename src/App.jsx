import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, NavLink } from 'react-router-dom'
import { ShieldAlert, Map, BookOpen, Info, MessageCircle } from 'lucide-react'
import HomePage from './pages/HomePage'

const MitigationPage = lazy(() => import('./pages/MitigationPage'))
const MethodPage = lazy(() => import('./pages/MethodPage'))
const AssistantPage = lazy(() => import('./pages/AssistantPage'))
const AdminReportsPage = lazy(() => import('./pages/AdminReportsPage'))

function PageLoading() {
  return (
    <div
      className="flex-1 flex items-center justify-center bg-slate-50 text-sm text-slate-600"
      role="status"
      aria-live="polite"
    >
      Memuat halaman...
    </div>
  )
}

function App() {
  const navClass = ({ isActive }) =>
    `px-3 min-h-11 rounded-lg flex items-center gap-1.5 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 ${
      isActive
        ? 'bg-slate-800 text-orange-400 font-semibold'
        : 'text-slate-200 hover:bg-slate-800'
    }`

  return (
    <BrowserRouter>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[2000] focus:bg-white focus:px-4 focus:py-3 focus:font-semibold focus:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500"
      >
        Lewati ke konten utama
      </a>
      <div className="flex h-screen w-full flex-col overflow-hidden bg-slate-50">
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

          <nav aria-label="Navigasi utama" className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm">
            <NavLink to="/" className={navClass}>
              <Map className="w-4 h-4" />
              <span className="sr-only sm:not-sr-only">Peta</span>
            </NavLink>
            <NavLink to="/panduan" className={navClass}>
              <BookOpen className="w-4 h-4" />
              <span className="sr-only sm:not-sr-only">Panduan</span>
            </NavLink>
            <NavLink to="/metode" className={navClass}>
              <Info className="w-4 h-4" />
              <span className="sr-only sm:not-sr-only">Metode</span>
            </NavLink>
            <NavLink to="/asisten" className={navClass}>
              <MessageCircle className="w-4 h-4" />
              <span className="sr-only sm:not-sr-only">Asisten</span>
            </NavLink>
          </nav>
        </header>

        {/* Konten Halaman */}
        <main id="main-content" className="flex flex-col flex-1 min-h-0">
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
            <Route
              path="/asisten"
              element={
                <Suspense fallback={<PageLoading />}>
                  <AssistantPage />
                </Suspense>
              }
            />
            <Route
              path="/admin/laporan"
              element={
                <Suspense fallback={<PageLoading />}>
                  <AdminReportsPage />
                </Suspense>
              }
            />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  )
}

export default App