import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, NavLink } from 'react-router-dom'
import {
  ShieldAlert,
  LayoutDashboard,
  BookOpen,
  Info,
  MessageCircle,
  ClipboardList,
  Activity,
  Map,
} from 'lucide-react'

import HomePage from './pages/HomePage'

const MitigationPage = lazy(() => import('./pages/MitigationPage'))
const MethodPage = lazy(() => import('./pages/MethodPage'))
const AssistantPage = lazy(() => import('./pages/AssistantPage'))
const AdminReportsPage = lazy(() => import('./pages/AdminReportsPage'))

const navigation = [
  {
    label: 'Dashboard',
    path: '/',
    icon: LayoutDashboard,
    end: true,
  },
  {
    label: 'Panduan Mitigasi',
    path: '/panduan',
    icon: BookOpen,
  },
  {
    label: 'Metodologi',
    path: '/metode',
    icon: Info,
  },
  {
    label: 'Asisten',
    path: '/asisten',
    icon: MessageCircle,
  },
  {
    label: 'Laporan Warga',
    path: '/admin/laporan',
    icon: ClipboardList,
  },
]

function PageLoading() {
  return (
    <div
      className="flex flex-1 items-center justify-center bg-slate-100 text-sm text-slate-600"
      role="status"
      aria-live="polite"
    >
      Memuat halaman...
    </div>
  )
}

function NavigationLink({ item, mobile = false }) {
  const Icon = item.icon

  return (
    <NavLink
      to={item.path}
      end={item.end}
      title={item.label}
      aria-label={item.label}
      className={({ isActive }) =>
        `group flex items-center gap-3 rounded-lg transition-colors
        focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2
        focus-visible:outline-orange-400
        ${
          mobile
            ? 'min-h-10 justify-center px-3'
            : 'min-h-11 px-3'
        }
        ${
          isActive
            ? 'bg-orange-500/15 text-orange-400'
            : 'text-slate-300 hover:bg-slate-800 hover:text-white'
        }`
      }
    >
      <Icon className="h-5 w-5 shrink-0" />
      {!mobile && (
        <span className="text-sm font-medium">{item.label}</span>
      )}
    </NavLink>
  )
}

function App() {
  return (
    <BrowserRouter>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[3000] focus:bg-white focus:px-4 focus:py-3 focus:font-semibold focus:text-slate-900"
      >
        Lewati ke konten utama
      </a>

      <div className="flex h-dvh w-full flex-col overflow-hidden bg-slate-100">

        {/* HEADER */}
        <header className="relative z-[1500] flex h-16 shrink-0 items-center justify-between border-b border-slate-700 bg-[#14283f] px-4 text-white shadow-md md:px-6">

          <NavLink to="/" className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-orange-500">
              <ShieldAlert className="h-6 w-6 text-white" />
            </div>

            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold tracking-wide">
                SiagaSumut
              </h1>
              <p className="hidden text-[10px] tracking-wide text-slate-300 sm:block">
                DISASTER INTELLIGENCE SYSTEM
              </p>
            </div>
          </NavLink>

          <div className="hidden items-center gap-2 text-right md:flex">
            <Activity className="h-4 w-4 text-orange-400" />
            <div>
              <p className="text-xs font-semibold text-slate-100">
                Pusat Pemantauan Risiko
              </p>
              <p className="text-[10px] text-slate-400">
                Sumatera Utara, Indonesia
              </p>
            </div>
          </div>

          {/* Navigasi mobile */}
          <nav
            aria-label="Navigasi mobile"
            className="flex items-center gap-1 md:hidden"
          >
            {navigation.map((item) => (
              <NavigationLink
                key={item.path}
                item={item}
                mobile
              />
            ))}
          </nav>
        </header>

        {/* AREA APLIKASI */}
        <div className="flex min-h-0 flex-1 overflow-hidden">

          {/* SIDEBAR DESKTOP */}
          <aside className="z-20 hidden w-60 shrink-0 flex-col border-r border-slate-700 bg-[#192f48] text-white md:flex">

            <div className="border-b border-slate-700 px-4 py-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">
                Menu Utama
              </p>
              <p className="mt-1 text-xs text-slate-300">
                Sistem informasi kebencanaan
              </p>
            </div>

            <nav
              aria-label="Navigasi utama"
              className="flex flex-1 flex-col gap-1 px-3 py-4"
            >
              {navigation.map((item) => (
                <NavigationLink key={item.path} item={item} />
              ))}
            </nav>

            <div className="border-t border-slate-700 p-4">
              <div className="flex items-center gap-2">
                <Map className="h-4 w-4 text-orange-400" />
                <span className="text-xs font-semibold text-slate-300">
                  SIAGASUMUT
                </span>
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
                Informasi risiko banjir dan tanah longsor di Sumatera Utara.
              </p>
            </div>
          </aside>

          {/* KONTEN HALAMAN */}
          <main
            id="main-content"
            className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
          >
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
      </div>
    </BrowserRouter>
  )
}

export default App
