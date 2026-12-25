import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { BrowserRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import {
  ArrowUpRight,
  BellRing,
  BookOpen,
  ClipboardList,
  Info,
  Map,
  Menu,
  MessageCircle,
  X,
} from 'lucide-react'

import HomePage from './pages/HomePage'
import PushNotificationSettings from './components/PushNotificationSettings'
import { REGIONS } from './data/regions'

const MitigationPage = lazy(() => import('./pages/MitigationPage'))
const MethodPage = lazy(() => import('./pages/MethodPage'))
const AssistantPage = lazy(() => import('./pages/AssistantPage'))
const ReportsPage = lazy(() => import('./pages/ReportsPage'))

const navigation = [
  { label: 'Peta', path: '/', icon: Map, end: true },
  { label: 'Laporan Warga', path: '/laporan', icon: ClipboardList },
  { label: 'Asisten', path: '/asisten', icon: MessageCircle },
  { label: 'Panduan', path: '/panduan', icon: BookOpen },
  { label: 'Metode', path: '/metode', icon: Info },
]

function NavigationItem({ item, onClick }) {
  const Icon = item.icon

  return (
    <NavLink
      to={item.path}
      end={item.end}
      onClick={onClick}
      className={({ isActive }) => (
        `ss-nav-link flex min-h-11 items-center gap-2 ss-btn px-3 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A4D33] ${
          isActive
            ? 'ss-nav-link-active bg-[#EFFAF2] text-[#063B2A]'
            : 'text-[#4A5D54] hover:text-white'
        }`
      )}
    >
      {({ isActive }) => (
        <>
          <span
            className={`ss-nav-diamond h-2 w-2 shrink-0 ${isActive ? 'ss-nav-diamond-active bg-[#B7F34A]' : 'bg-[#0A4D33]/25'}`}
            aria-hidden="true"
          />
          <Icon className="h-4 w-4 shrink-0 lg:hidden" aria-hidden="true" />
          <span>{item.label}</span>
        </>
      )}
    </NavLink>
  )
}

function MobileNavigationMenu() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
        aria-expanded={mobileMenuOpen}
        aria-controls="mobile-site-navigation"
        onClick={() => setMobileMenuOpen((open) => !open)}
        className="ss-liquid inline-flex h-11 w-11 shrink-0 items-center justify-center ss-icon border border-[#DCE5DE] text-[#063B2A] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A4D33] lg:hidden"
      >
        {mobileMenuOpen
          ? <X className="h-5 w-5" aria-hidden="true" />
          : <Menu className="h-5 w-5" aria-hidden="true" />}
      </button>

      {mobileMenuOpen && (
        <nav
          id="mobile-site-navigation"
          aria-label="Navigasi mobile"
          className="ss-menu-pop absolute right-0 top-full z-50 mt-3 w-[min(20rem,calc(100vw-1.5rem))] ss-card border border-[#DCE5DE] bg-white p-2 shadow-xl lg:hidden"
        >
          {navigation.map((item) => (
            <NavigationItem
              key={item.path}
              item={item}
              onClick={() => setMobileMenuOpen(false)}
            />
          ))}
        </nav>
      )}
    </>
  )
}

function SiteHeader({ onOpenNotifications }) {
  const location = useLocation()

  return (
    <header className="relative z-[1500] bg-[#063B2A] px-3 pb-6 pt-4 sm:px-6 sm:pt-6">
      <div className="relative mx-auto flex min-h-[4.25rem] max-w-[1240px] items-center justify-between gap-2 rounded-full border border-[#DCE5DE] bg-white px-2.5 shadow-[0_8px_28px_rgba(6,59,42,0.12)] max-[360px]:px-1.5 sm:px-4">
        <NavLink
          to="/"
          aria-label="SiagaSumut, beranda peta kewaspadaan"
          className="ss-logo flex min-h-11 shrink-0 items-center ss-input bg-white px-1.5 py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A4D33]"
        >
          <img
            src="/logo/logo-web.png"
            alt="SiagaSumut — Peta Kewaspadaan Banjir dan Longsor"
            className="h-10 w-[6.9rem] object-contain max-[360px]:h-9 max-[360px]:w-[4.8rem] sm:w-32"
          />
        </NavLink>

        <nav aria-label="Navigasi utama" className="hidden items-center gap-1 lg:flex">
          {navigation.map((item) => <NavigationItem key={item.path} item={item} />)}
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenNotifications}
            className="ss-liquid ss-liquid-lime inline-flex min-h-11 items-center gap-2 ss-btn bg-[#B7F34A] py-1 pl-3 pr-1.5 text-xs font-bold text-[#063B2A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A4D33] max-[360px]:gap-1 max-[360px]:px-2 max-[360px]:text-[10px] sm:pl-4 sm:text-sm"
          >
            <BellRing className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Peringatan</span>
            <span className="hidden sm:inline">Aktifkan Peringatan</span>
            <span className="flex h-8 w-8 items-center justify-center ss-icon bg-[#063B2A] text-white max-[360px]:hidden">
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </span>
          </button>

          <MobileNavigationMenu key={location.pathname} />
        </div>
      </div>
    </header>
  )
}

function SiteFooter() {
  return (
    <footer className="bg-[#063B2A] px-5 py-10 text-[#C9FCE3] sm:px-8 sm:py-12">
      <div className="mx-auto grid max-w-[1240px] gap-8 md:grid-cols-[1.3fr_0.7fr_1fr] md:gap-12">
        <div>
          <NavLink
            to="/"
            aria-label="SiagaSumut, beranda"
            className="ss-logo inline-flex min-h-12 items-center ss-panel bg-white px-2 py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#B7F34A]"
          >
            <img
              src="/logo/logo-web.png"
              alt="SiagaSumut"
              className="h-10 w-28 object-contain"
            />
          </NavLink>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-[#C9FCE3]">
            Peta kewaspadaan dinamis banjir dan longsor untuk 33 kabupaten/kota di Sumatera Utara.
            Bukan sistem peringatan resmi pemerintah.
          </p>
        </div>

        <div>
          <h2 className="font-bold text-[#B7F34A]">Navigasi</h2>
          <nav aria-label="Navigasi footer" className="mt-3 flex flex-col items-start gap-2 text-sm">
            {navigation.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.end}
                className="ss-footer-link min-h-8 rounded underline-offset-4 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B7F34A]"
              >
                {item.label === 'Peta' ? 'Peta Kewaspadaan' : item.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div>
          <h2 className="font-bold text-[#B7F34A]">Sumber Data &amp; Rujukan</h2>
          <p className="mt-3 text-sm leading-relaxed text-[#C9FCE3]">
            Curah hujan &amp; prakiraan: BMKG dan Open-Meteo · Riwayat kejadian: DIBI BNPB ·
            Topografi &amp; batas wilayah: DEMNAS dan BIG · Rujukan resmi: BPBD Provinsi Sumatera Utara.
          </p>
          <p className="mt-3 text-xs leading-relaxed text-[#C9FCE3]">
            Indeks berskala kabupaten/kota, bukan probabilitas dan bukan pengganti peringatan resmi.
          </p>
        </div>
      </div>
      <p className="mx-auto mt-8 max-w-[1240px] border-t border-white/15 pt-4 text-xs text-[#C9FCE3]">
        © SiagaSumut · Informasi untuk kesiapsiagaan masyarakat.
      </p>
    </footer>
  )
}

function NotificationDialog({ open, onOpenChange }) {
  const dialogRef = useRef(null)
  const defaultRegion = REGIONS[0]

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="notification-dialog-title"
      onClose={() => onOpenChange(false)}
      className="m-auto max-h-[calc(100dvh-1.5rem)] w-[min(42rem,calc(100vw-1.5rem))] overflow-y-auto ss-card-alt border border-[#DCE5DE] bg-white p-0 text-[#063B2A] shadow-2xl backdrop:bg-[#063B2A]/60"
    >
      <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[#DCE5DE] bg-white/95 px-5 py-4 backdrop-blur sm:px-7">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-[#4A5D54]">
            Notifikasi browser
          </p>
          <h2 id="notification-dialog-title" className="mt-1 text-xl font-bold text-[#063B2A]">
            Aktifkan Peringatan
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-[#4A5D54]">
            Pilih kabupaten/kota yang ingin dipantau. Izin browser diminta hanya setelah Anda memilih aktifkan.
          </p>
        </div>
        <button
          type="button"
          autoFocus
          onClick={() => onOpenChange(false)}
          aria-label="Tutup pengaturan peringatan"
          className="inline-flex min-h-11 min-w-11 items-center justify-center ss-icon text-[#063B2A] hover:bg-[#EFFAF2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A4D33]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <div className="p-4 sm:p-7">
        <PushNotificationSettings
          regionCode={defaultRegion.code}
          regionName={defaultRegion.name}
        />
      </div>
    </dialog>
  )
}

function PageLoading() {
  return (
    <div
      className="flex flex-1 items-center justify-center bg-[#EFFAF2] text-sm text-[#4A5D54]"
      role="status"
      aria-live="polite"
    >
      Memuat halaman…
    </div>
  )
}

function useRevealOnScroll() {
  const { pathname } = useLocation()
  useEffect(() => {
    const nodes = document.querySelectorAll('.ss-reveal:not(.ss-revealed)')
    if (nodes.length === 0) return undefined
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches
      || !('IntersectionObserver' in window)) {
      nodes.forEach((node) => node.classList.add('ss-revealed'))
      return undefined
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('ss-revealed')
          observer.unobserve(entry.target)
        }
      })
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' })
    nodes.forEach((node) => observer.observe(node))
    return () => observer.disconnect()
  }, [pathname])
}

function AppShell() {
  const [notificationDialogOpen, setNotificationDialogOpen] = useState(false)
  const { pathname } = useLocation()
  useRevealOnScroll()

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[3000] focus:ss-btn focus:bg-white focus:px-4 focus:py-3 focus:font-semibold focus:text-[#063B2A] focus:shadow-lg"
      >
        Lewati ke konten utama
      </a>

      <div className="flex min-h-dvh flex-col bg-white text-[#063B2A]">
        <SiteHeader onOpenNotifications={() => setNotificationDialogOpen(true)} />
        <main
          id="main-content"
          className="flex min-h-[calc(100dvh-12rem)] min-w-0 flex-1 flex-col"
        >
          <div key={pathname} className="ss-page-in flex min-w-0 flex-1 flex-col">
          <Routes>
            <Route
              path="/"
              element={<HomePage onOpenNotifications={() => setNotificationDialogOpen(true)} />}
            />
            <Route
              path="/panduan"
              element={<Suspense fallback={<PageLoading />}><MitigationPage /></Suspense>}
            />
            <Route
              path="/metode"
              element={<Suspense fallback={<PageLoading />}><MethodPage /></Suspense>}
            />
            <Route
              path="/asisten"
              element={<Suspense fallback={<PageLoading />}><AssistantPage /></Suspense>}
            />
            <Route
              path="/laporan"
              element={<Suspense fallback={<PageLoading />}><ReportsPage /></Suspense>}
            />
          </Routes>
          </div>
        </main>
        <SiteFooter />
        <NotificationDialog
          open={notificationDialogOpen}
          onOpenChange={setNotificationDialogOpen}
        />
      </div>
    </>
  )
}

function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  )
}

export default App
