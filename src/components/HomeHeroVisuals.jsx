import { HERO_SLIDES } from '../hooks/heroSlideshow'
import { useMemo } from 'react'
import { ShieldCheck } from 'lucide-react'
import { REGIONS } from '../data/regions'
import { getRiskMeta } from '../utils/riskHelpers'

export function HeroSlideshowBackground({ index }) {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      {HERO_SLIDES.map((slide, slideIndex) => (
        <img
          key={slide.src}
          src={slide.src}
          alt=""
          loading={slideIndex === 0 ? 'eager' : 'lazy'}
          className={`hero-slide absolute inset-0 h-full w-full object-cover ${
            slideIndex === index ? 'hero-slide-active opacity-100' : 'opacity-0'
          }`}
        />
      ))}
      {/* Gradasi hitam netral sangat tipis hanya di sisi teks; sisi kanan foto bening penuh. */}
      <div className="absolute inset-y-0 left-0 w-[62%] bg-gradient-to-r from-black/45 via-black/18 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/25 to-transparent" />
    </div>
  )
}

const MAP_BOUNDS = { minLon: 97.0, maxLon: 100.5, minLat: -0.75, maxLat: 4.4 }
const MAP_WIDTH = 420
const MAP_HEIGHT = 330

function project(lon, lat) {
  return [
    ((lon - MAP_BOUNDS.minLon) / (MAP_BOUNDS.maxLon - MAP_BOUNDS.minLon)) * MAP_WIDTH,
    MAP_HEIGHT - ((lat - MAP_BOUNDS.minLat) / (MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat)) * MAP_HEIGHT,
  ]
}

function ringPath(ring) {
  const step = Math.max(1, Math.floor(ring.length / 90))
  const points = ring.filter((_, i) => i % step === 0)
  if (points.length < 3) return ''
  return points.map(([lon, lat], i) => {
    const [x, y] = project(lon, lat)
    return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`
  }).join(' ') + ' Z'
}

function geometryPath(geometry) {
  if (!geometry) return ''
  if (geometry.type === 'Polygon') return geometry.coordinates.map(ringPath).join(' ')
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.flatMap((polygon) => polygon.map(ringPath)).join(' ')
  }
  return ''
}

export function HeroMapCard({ geoData, points, statusLabel, isLive }) {
  const paths = useMemo(
    () => (geoData?.features || []).map((feature) => geometryPath(feature.geometry)).filter(Boolean),
    [geoData],
  )
  const regionByCode = useMemo(
    () => new Map(REGIONS.map((region) => [region.code, region])),
    [],
  )
  const plotted = points
    .map((point) => ({ ...point, region: regionByCode.get(point.code) }))
    .filter((point) => point.region)

  return (
    <div className="relative mx-auto w-full max-w-[30rem]">
      <div className="relative rounded-[2rem] border border-white/15 bg-[#0A4D33]/70 p-5 shadow-[0_24px_70px_rgba(0,0,0,0.28)] backdrop-blur sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#B7F34A]">
            SiagaSumut
          </span>
          <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[10px] font-semibold text-[#E8F8E9]">
            Sumatera Utara
          </span>
        </div>

        <div className="relative mt-4 overflow-hidden rounded-[1.4rem] border border-white/10 bg-[#052e20]">
          <svg
            viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
            className="block aspect-[14/11] w-full"
            role="img"
            aria-label="Peta ringkasan titik kewaspadaan Sumatera Utara"
          >
            <defs>
              <radialGradient id="hero-map-glow" cx="62%" cy="38%" r="75%">
                <stop offset="0%" stopColor="#14684a" />
                <stop offset="100%" stopColor="#052e20" />
              </radialGradient>
            </defs>
            <rect width={MAP_WIDTH} height={MAP_HEIGHT} fill="url(#hero-map-glow)" />
            {paths.map((d, i) => (
              <path
                key={i}
                d={d}
                fill="rgba(31,122,84,0.55)"
                stroke="rgba(183,243,74,0.35)"
                strokeWidth="0.7"
              />
            ))}
          </svg>

          {plotted.map((point, i) => {
            const [x, y] = project(point.region.longitude, point.region.latitude)
            const left = (x / MAP_WIDTH) * 100
            const top = (y / MAP_HEIGHT) * 100
            const color = point.score == null ? '#B7F34A' : getRiskMeta(point.score).color
            const flip = left > 62
            return (
              <span
                key={point.code}
                className="absolute flex items-center gap-1.5"
                style={{
                  left: `${left}%`,
                  top: `${top}%`,
                  transform: flip ? 'translate(calc(-100% + 5px), -50%)' : 'translate(-5px, -50%)',
                  flexDirection: flip ? 'row-reverse' : 'row',
                }}
              >
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span
                    className="hero-map-pulse absolute inline-flex h-full w-full rounded-full opacity-70"
                    style={{ backgroundColor: color, animationDelay: `${i * 0.45}s` }}
                  />
                  <span
                    className="relative inline-flex h-2.5 w-2.5 rounded-full border border-white/70"
                    style={{ backgroundColor: color }}
                  />
                </span>
                <span className="whitespace-nowrap rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                  {point.shortName}
                  {point.score != null && (
                    <span className="text-[#B7F34A]"> · {Math.round(point.score)}</span>
                  )}
                </span>
              </span>
            )
          })}

          <span className="absolute bottom-3 left-3 rounded-full border border-white/15 bg-black/40 px-3 py-1 text-[10px] font-semibold text-white backdrop-blur-sm">
            Pantauan Banjir &amp; Longsor
          </span>
          <span
            className={`absolute bottom-3 right-3 rounded-full px-2.5 py-1 text-[10px] font-bold ${
              isLive ? 'bg-[#B7F34A] text-[#063B2A]' : 'bg-black/45 text-white backdrop-blur-sm'
            }`}
          >
            {isLive ? 'LIVE' : statusLabel}
          </span>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-sm font-semibold text-white">
            <ShieldCheck className="h-4 w-4 text-[#B7F34A]" aria-hidden="true" />
            Indeks kewaspadaan
          </span>
          <span className="text-xs font-semibold text-[#B7F34A]">{REGIONS.length} wilayah</span>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-[#C9FCE3]/85">
          Titik menunjukkan wilayah dengan indeks tertinggi pada data yang tersedia.
          Peta interaktif lengkap ada di bawah.
        </p>
      </div>
    </div>
  )
}
