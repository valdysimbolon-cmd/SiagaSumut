import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { MapContainer, TileLayer, GeoJSON, ZoomControl, useMap } from 'react-leaflet'
import L from 'leaflet'
import {
  ArrowUpRight,
  BellRing,
  CloudRain,
  Clock3,
  Database,
  LocateFixed,
  MapPin,
  Search,
  ShieldCheck,
  Star,
} from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { getRiskMeta } from '../utils/riskHelpers'
import { formatGeoName } from '../data/mockRiskData'
import { REGIONS } from '../data/regions'
import { PUBLIC_CAMERA_REGISTRY } from '../data/publicCameraRegistry'
import { getRegionForecastRisk } from '../data/forecastRiskData'
import { getForecastState } from '../utils/forecastState'
import { getCameraCoverage, validatePublicCameraRegistry } from '../utils/publicCameras'
import {
  getMapLegendVisibility,
  INITIAL_MAP_LAYERS,
  MAP_LAYERS,
  toggleMapLayerVisibility,
} from '../utils/mapLayers'
import { getRisks } from '../services/riskApi'
import {
  getSnapshotDates,
  markRiskRecordsAsCached,
  readRiskSnapshot,
  saveRiskSnapshot,
} from '../services/riskCache'
import {
  getBrowserStorage,
  readFavoriteRegions,
  saveFavoriteRegions,
} from '../utils/userPreferences'
import { findRegionAtCoordinates } from '../utils/regionLocation'
import CitizenReportMapLayer from '../components/CitizenReportMapLayer'
import PublicCameraMapLayer from '../components/PublicCameraMapLayer'
import EvacuationMapLayer from '../components/EvacuationMapLayer'
import { EVACUATION_POINTS } from '../data/evacuationPoints'
import RegionDetailPanel from '../components/RegionDetailPanel'
import AdministrativeDetailPanel from '../components/AdministrativeDetailPanel'
import { HeroMapCard, HeroSlideshowBackground } from '../components/HomeHeroVisuals'
import { HERO_SLIDES, useHeroSlideshow } from '../hooks/heroSlideshow'
import { createRiskAutoRefresh } from '../hooks/riskAutoRefresh'
import { getInitialMapViewState } from '../utils/mapReset'

const MOBILE_MAP_OVERLAY_INSET = 460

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

function isValidDateParam(value) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsedDate = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === value
}

function MapViewportController({ geoData, targetFeature, targetMaxZoom = 10, resetToken = 0 }) {
  const map = useMap()
  const lastResetTokenRef = useRef(resetToken)
  useEffect(() => {
    const isReset = resetToken !== lastResetTokenRef.current
    lastResetTokenRef.current = resetToken
    const feature = isReset ? geoData : (targetFeature || geoData)
    if (!feature) return
    if (isReset) map.closePopup()

    const bounds = L.geoJSON(feature).getBounds()
    if (bounds.isValid()) {
      const sidePadding = targetFeature ? 50 : 36
      const topPadding = window.matchMedia('(max-width: 639px)').matches
        ? MOBILE_MAP_OVERLAY_INSET
        : sidePadding
      map.fitBounds(bounds, {
        paddingTopLeft: [sidePadding, topPadding],
        paddingBottomRight: [sidePadding, sidePadding],
        maxZoom: !isReset && targetFeature ? targetMaxZoom : 9,
        animate: isReset && !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      })
    }
  }, [geoData, targetFeature, targetMaxZoom, resetToken, map])
  return null
}

function MapFocusController({ target }) {
  const map = useMap()
  useEffect(() => {
    if (!target) return
    map.setView(
      [target.latitude, target.longitude],
      Math.max(map.getZoom(), 12),
      { animate: false },
    )
  }, [map, target])
  return null
}

function CountUp({ value, decimals = 0 }) {
  const [shown, setShown] = useState(value)
  const [previousValue, setPreviousValue] = useState(value)
  const ref = useRef(null)
  if (value !== previousValue) {
    setPreviousValue(value)
    setShown(value)
  }
  useEffect(() => {
    const node = ref.current
    if (!node || typeof value !== 'number' || !Number.isFinite(value)) return undefined
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return undefined
    }
    let frame = 0
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      observer.disconnect()
      const started = performance.now()
      const tick = (now) => {
        const progress = Math.min((now - started) / 900, 1)
        setShown(value * (1 - (1 - progress) ** 3))
        if (progress < 1) frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    }, { threshold: 0.4 })
    observer.observe(node)
    return () => { observer.disconnect(); cancelAnimationFrame(frame) }
  }, [value])
  return (
    <span ref={ref}>
      {Number(shown).toLocaleString('id-ID', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })}
    </span>
  )
}

export default function HomePage({ onOpenNotifications }) {
  const sumutCenter = [2.1154, 99.5451]
  const [searchParams, setSearchParams] = useSearchParams()
  const today = getJakartaDate()
  const requestedRegionCode = searchParams.get('region')
  const requestedDate = searchParams.get('date')
  const requestedHazard = searchParams.get('hazard')
  const [geoData, setGeoData] = useState(null)
  const [geoLoading, setGeoLoading] = useState(true)
  const [geoLoadError, setGeoLoadError] = useState(null)
  const [geoRetryCount, setGeoRetryCount] = useState(0)
  const [selectedForecastDate, setSelectedForecastDate] = useState(
    () => isValidDateParam(requestedDate) ? requestedDate : today,
  )
  const [hazardType, setHazardType] = useState(
    () => ['all', 'flood', 'landslide'].includes(requestedHazard) ? requestedHazard : 'all',
  )
  const [selectedRegionCode, setSelectedRegionCode] = useState(
    () => REGIONS.some((region) => region.code === requestedRegionCode) ? requestedRegionCode : null,
  )
  const [mapAdminLevel, setMapAdminLevel] = useState('kabkota')
  const [mapLayers, setMapLayers] = useState(INITIAL_MAP_LAYERS)
  const [isCameraPopupOpen, setIsCameraPopupOpen] = useState(false)
  const [reportRefreshToken, setReportRefreshToken] = useState(0)
  const [submittedReports, setSubmittedReports] = useState([])
  const [reportLayerError, setReportLayerError] = useState('')
  const [cameraMapTarget, setCameraMapTarget] = useState(null)
  const [mapResetToken, setMapResetToken] = useState(0)
  const mapToolsRef = useRef(null)
  const [selectedKecamatanCode, setSelectedKecamatanCode] = useState(null)
  const [selectedDesaCode, setSelectedDesaCode] = useState(null)
  const [adminGeoData, setAdminGeoData] = useState(null)
  const [adminGeoLoading, setAdminGeoLoading] = useState(false)
  const [adminGeoError, setAdminGeoError] = useState(null)
  const [adminGeoRetryCount, setAdminGeoRetryCount] = useState(0)
  const [localRiskData, setLocalRiskData] = useState(null)
  const [localRiskLoading, setLocalRiskLoading] = useState(false)
  const [localRiskError, setLocalRiskError] = useState(null)
  const [localRiskRetryCount, setLocalRiskRetryCount] = useState(0)
  const [adminSearchTerm, setAdminSearchTerm] = useState('')
  const [linkMessage] = useState(() => (
    (requestedRegionCode && !REGIONS.some((region) => region.code === requestedRegionCode))
    || (requestedDate && !isValidDateParam(requestedDate))
    || (requestedHazard && !['all', 'flood', 'landslide'].includes(requestedHazard))
      ? 'Sebagian parameter tautan tidak dikenali; tampilan memakai pilihan yang tersedia.'
      : ''
  ))
  const initialRiskSnapshot = useMemo(
    () => readRiskSnapshot(getBrowserStorage()),
    [],
  )
  const [riskForecasts, setRiskForecasts] = useState(
    () => initialRiskSnapshot.snapshot
      ? markRiskRecordsAsCached(initialRiskSnapshot.snapshot.records)
      : [],
  )
  const [riskApiLoading, setRiskApiLoading] = useState(true)
  const [riskApiError, setRiskApiError] = useState(null)
  const [riskRefreshWarning, setRiskRefreshWarning] = useState(null)
  const riskAutoRefreshRef = useRef(null)
  const hasRiskDataRef = useRef(Boolean(initialRiskSnapshot.snapshot))
  const [isUsingCachedData, setIsUsingCachedData] = useState(Boolean(initialRiskSnapshot.snapshot))
  const [riskCacheSavedAt, setRiskCacheSavedAt] = useState(initialRiskSnapshot.snapshot?.savedAt || null)
  const [riskCacheWarning, setRiskCacheWarning] = useState(initialRiskSnapshot.error)
  const [isBrowserOnline, setIsBrowserOnline] = useState(() => navigator.onLine)
  const [locationMessage, setLocationMessage] = useState('')
  const [locationError, setLocationError] = useState(false)
  const [isLocating, setIsLocating] = useState(false)
  const [favoriteState, setFavoriteState] = useState(
    () => readFavoriteRegions(getBrowserStorage(), REGIONS.map((region) => region.code)),
  )
  const [currentTime, setCurrentTime] = useState(null)
  const [heroPaused, setHeroPaused] = useState(false)
  const heroSlideshow = useHeroSlideshow(heroPaused)
  const cameraRegistryState = useMemo(
    () => validatePublicCameraRegistry(PUBLIC_CAMERA_REGISTRY),
    [],
  )
  const publicCameras = cameraRegistryState.cameras
  const handleCitizenReportSubmitted = useCallback((report) => {
    setSubmittedReports((current) => [
      report,
      ...current.filter((item) => item.id !== report.id),
    ])
    setReportRefreshToken((current) => current + 1)
    setMapLayers((current) => ({ ...current, reports: true }))
  }, [])
  const handleReportLayerError = useCallback((message) => {
    setReportLayerError(message)
  }, [])
  const focusCameraOnMap = useCallback((camera) => {
    setMapLayers((current) => ({ ...current, cameras: true }))
    setCameraMapTarget((current) => ({
      latitude: camera.latitude,
      longitude: camera.longitude,
      requestId: (current?.requestId || 0) + 1,
    }))
  }, [])
  const cachedDates = useMemo(() => getSnapshotDates(riskForecasts), [riskForecasts])
  const dayTabs = useMemo(() => {
    const availableDates = cachedDates.slice(-3).reverse()

    if (availableDates.length > 0) {
      return availableDates.map((date, index) => {
        const label = date === today
          ? 'Hari Ini'
          : date === getJakartaDate(-1)
            ? 'Kemarin'
            : date === getJakartaDate(1)
              ? 'Besok'
              : date > today
                ? 'Prakiraan'
                : 'Data Sebelumnya'

        return {
          id: index,
          label,
          date,
        }
      })
    }

    return [
      { id: 0, label: 'Hari Ini', date: today },
      { id: 1, label: 'Besok', date: getJakartaDate(1) },
      { id: 2, label: 'Lusa', date: getJakartaDate(2) },
    ]
  }, [today, cachedDates])
  const selectedDay = Math.max(dayTabs.findIndex((day) => day.date === selectedForecastDate), 0)
  const activeDayTab = dayTabs[selectedDay] || dayTabs[0]
  const activeForecastDate = activeDayTab.date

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
    const applyRecords = (records) => {
      if (records.length === 0 && hasRiskDataRef.current) {
        setRiskRefreshWarning(
          'Pembaruan otomatis terakhir mengembalikan data kosong; menampilkan data terakhir yang tersedia.',
        )
        setRiskApiLoading(false)
        return
      }
      hasRiskDataRef.current = records.length > 0
      setRiskForecasts(records)
      setIsUsingCachedData(false)
      setRiskApiError(null)
      setRiskRefreshWarning(null)
      if (records.length > 0) {
        const result = saveRiskSnapshot(getBrowserStorage(), records)
        setRiskCacheSavedAt(result.savedAt)
        setRiskCacheWarning(result.error)
      }
      setRiskApiLoading(false)
    }
    const applyFailure = (error) => {
      if (hasRiskDataRef.current) {
        setRiskRefreshWarning(
          'Pembaruan otomatis terakhir gagal; menampilkan data terakhir yang tersedia. '
          + 'Halaman akan mencoba lagi secara berkala.',
        )
        setRiskApiLoading(false)
        return
      }
      const { snapshot, error: cacheError } = readRiskSnapshot(getBrowserStorage())
      if (snapshot) {
        hasRiskDataRef.current = true
        setRiskForecasts(markRiskRecordsAsCached(snapshot.records))
        setIsUsingCachedData(true)
        setRiskCacheSavedAt(snapshot.savedAt)
        setRiskCacheWarning(cacheError)
        setRiskApiError(null)
      } else {
        setIsUsingCachedData(false)
        setRiskApiError(error.message)
        setRiskCacheWarning(cacheError)
      }
      setRiskApiLoading(false)
    }

    const refresher = createRiskAutoRefresh({
      fetchRisks: ({ signal }) => getRisks({ signal }),
      onSuccess: applyRecords,
      onFailure: applyFailure,
    })
    riskAutoRefreshRef.current = refresher
    refresher.refreshNow('initial')
    refresher.start()
    return () => {
      refresher.stop()
      riskAutoRefreshRef.current = null
    }
  }, [])

  useEffect(() => {
    const updateOnlineStatus = () => setIsBrowserOnline(navigator.onLine)
    window.addEventListener('online', updateOnlineStatus)
    window.addEventListener('offline', updateOnlineStatus)
    return () => {
      window.removeEventListener('online', updateOnlineStatus)
      window.removeEventListener('offline', updateOnlineStatus)
    }
  }, [])

  const retryRiskRequest = () => {
    if (!hasRiskDataRef.current) setRiskApiLoading(true)
    setRiskApiError(null)
    riskAutoRefreshRef.current?.refreshNow('manual')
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

  const favoriteRegions = useMemo(
    () => regionOptions.filter((region) => favoriteState.codes.includes(region.code)),
    [regionOptions, favoriteState.codes],
  )
  const selectedFeature = useMemo(
    () => regionOptions.find((region) => region.code === selectedRegionCode)?.feature || null,
    [regionOptions, selectedRegionCode],
  )
  const selectedRegion = useMemo(
    () => REGIONS.find((region) => region.code === selectedRegionCode) || null,
    [selectedRegionCode],
  )

  useEffect(() => {
    if (mapAdminLevel === 'kabkota' || !selectedRegionCode) return undefined
    if (adminGeoData?.metadata?.bpsRegionCode === selectedRegionCode) return undefined

    const controller = new AbortController()
    let cancelled = false

    fetch(`/data/sumut-big/${selectedRegionCode}.geojson`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json()
      })
      .then((data) => {
        if (
          data.type !== 'FeatureCollection'
          || data.metadata?.bpsRegionCode !== selectedRegionCode
          || !Array.isArray(data.features)
        ) {
          throw new Error('Struktur batas BIG tidak sesuai.')
        }
        if (!cancelled) setAdminGeoData(data)
      })
      .catch((error) => {
        if (!cancelled && error.name !== 'AbortError') {
          setAdminGeoError(`Batas kecamatan/desa gagal dimuat (${error.message}).`)
        }
      })
      .finally(() => {
        if (!cancelled) setAdminGeoLoading(false)
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [mapAdminLevel, selectedRegionCode, adminGeoData?.metadata?.bpsRegionCode, adminGeoRetryCount])

  useEffect(() => {
    if (mapAdminLevel === 'kabkota' || !selectedRegionCode) return undefined
    if (localRiskData?.bpsRegionCode === selectedRegionCode) return undefined

    const controller = new AbortController()
    let cancelled = false
    fetch(`/data/sumut-big-risk/${selectedRegionCode}.json`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json()
      })
      .then((data) => {
        if (
          data.schemaVersion !== 1
          || data.bpsRegionCode !== selectedRegionCode
          || data.dataStatus !== 'snapshot'
          || !Array.isArray(data.features)
        ) {
          throw new Error('Struktur skor lokal tidak sesuai.')
        }
        if (!cancelled) setLocalRiskData(data)
      })
      .catch((error) => {
        if (!cancelled && error.name !== 'AbortError') {
          setLocalRiskError(`Skor lokal gagal dimuat (${error.message}).`)
        }
      })
      .finally(() => {
        if (!cancelled) setLocalRiskLoading(false)
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [
    mapAdminLevel,
    selectedRegionCode,
    localRiskData?.bpsRegionCode,
    localRiskRetryCount,
  ])

  const selectRegion = (regionCode) => {
    setSelectedRegionCode(regionCode)
    setMapAdminLevel('kabkota')
    setSelectedKecamatanCode(null)
    setSelectedDesaCode(null)
    setLocalRiskData(null)
    setLocalRiskError(null)
    setAdminSearchTerm('')
  }

  const resetMapView = () => {
    const initial = getInitialMapViewState(today)
    setSelectedRegionCode(initial.selectedRegionCode)
    setMapAdminLevel(initial.mapAdminLevel)
    setSelectedKecamatanCode(initial.selectedKecamatanCode)
    setSelectedDesaCode(initial.selectedDesaCode)
    setHazardType(initial.hazardType)
    setSelectedForecastDate(initial.selectedForecastDate)
    setMapLayers(initial.mapLayers)
    setCameraMapTarget(initial.cameraMapTarget)
    setAdminSearchTerm(initial.adminSearchTerm)
    setLocationMessage(initial.locationMessage)
    setLocationError(initial.locationError)
    setLocalRiskData(null)
    setLocalRiskError(null)
    setIsCameraPopupOpen(false)
    setMapResetToken((current) => current + 1)
    if (mapToolsRef.current) mapToolsRef.current.open = false
  }

  const returnToParentMap = () => {
    if (mapAdminLevel === 'desa') {
      setMapAdminLevel('kecamatan')
      setSelectedDesaCode(null)
      return
    }
    if (mapAdminLevel === 'kecamatan') {
      setMapAdminLevel('kabkota')
      setSelectedKecamatanCode(null)
      setSelectedDesaCode(null)
      return
    }
    selectRegion(null)
  }

  const retryAdminGeoJson = () => {
    setAdminGeoData(null)
    setAdminGeoLoading(true)
    setAdminGeoError(null)
    setAdminGeoRetryCount((count) => count + 1)
  }

  const retryLocalRisk = () => {
    setLocalRiskData(null)
    setLocalRiskLoading(true)
    setLocalRiskError(null)
    setLocalRiskRetryCount((count) => count + 1)
  }

  const openAdminMap = () => {
    setAdminGeoLoading(adminGeoData?.metadata?.bpsRegionCode !== selectedRegionCode)
    setLocalRiskLoading(localRiskData?.bpsRegionCode !== selectedRegionCode)
    setAdminGeoError(null)
    setLocalRiskError(null)
    setMapAdminLevel('kecamatan')
  }

  const adminMapFeatures = useMemo(() => {
    if (!adminGeoData || mapAdminLevel === 'kabkota') return []
    const level = mapAdminLevel === 'kecamatan' ? 'kecamatan' : 'desa'
    return adminGeoData.features.filter((feature) => (
      feature.properties?.level === level
      && feature.properties?.CC_2 === selectedRegionCode
      && (
        level === 'kecamatan'
        || feature.properties?.PUM_KEC_CODE === selectedKecamatanCode
      )
    ))
  }, [adminGeoData, mapAdminLevel, selectedRegionCode, selectedKecamatanCode])

  const adminMapData = useMemo(() => ({
    type: 'FeatureCollection',
    features: adminMapFeatures,
  }), [adminMapFeatures])
  const displayedGeoData = mapAdminLevel === 'kabkota'
    ? geoData
    : adminGeoData ? adminMapData : null
  const selectedKecamatanFeature = useMemo(
    () => adminGeoData?.features.find((feature) => (
      feature.properties?.level === 'kecamatan'
      && feature.properties?.PUM_KEC_CODE === selectedKecamatanCode
    )) || null,
    [adminGeoData, selectedKecamatanCode],
  )
  const selectedDesaFeature = useMemo(
    () => adminGeoData?.features.find((feature) => (
      feature.properties?.level === 'desa'
      && feature.properties?.PUM_DESA_CODE === selectedDesaCode
    )) || null,
    [adminGeoData, selectedDesaCode],
  )
  const mapTargetFeature = mapAdminLevel === 'desa'
    ? selectedDesaFeature || selectedKecamatanFeature
    : mapAdminLevel === 'kecamatan'
      ? selectedKecamatanFeature || selectedFeature
      : selectedFeature
  const localRiskByCode = useMemo(() => {
    if (!localRiskData) return new Map()
    return new Map(localRiskData.features.map((feature) => [feature.code, feature]))
  }, [localRiskData])
  const selectedLocalFeature = useMemo(() => {
    if (!localRiskData) return null
    const code = selectedDesaCode || selectedKecamatanCode
    return localRiskByCode.get(code) || null
  }, [localRiskData, localRiskByCode, selectedDesaCode, selectedKecamatanCode])
  const selectedLocalForecast = useMemo(() => (
    selectedLocalFeature?.forecasts.find(
      (forecast) => forecast.forecastDate === activeForecastDate,
    ) || null
  ), [selectedLocalFeature, activeForecastDate])
  const adminSearchResults = useMemo(() => {
    if (!localRiskData || adminSearchTerm.trim().length < 2) return []
    const query = adminSearchTerm.trim().toLowerCase()
    return localRiskData.features
      .filter((feature) => (
        feature.name.toLowerCase().includes(query)
        || feature.parentKecamatanName?.toLowerCase().includes(query)
      ))
      .slice(0, 12)
  }, [localRiskData, adminSearchTerm])

  const getLocalForecastForFeature = (feature) => {
    const code = feature.properties?.level === 'kecamatan'
      ? feature.properties.PUM_KEC_CODE
      : feature.properties.PUM_DESA_CODE
    const localFeature = localRiskByCode.get(code)
    return {
      feature: localFeature,
      forecast: localFeature?.forecasts.find(
        (forecast) => forecast.forecastDate === activeForecastDate,
      ) || null,
    }
  }

  const selectAdminSearchResult = (feature) => {
    setSelectedKecamatanCode(feature.parentKecamatanCode)
    setSelectedDesaCode(feature.level === 'desa' ? feature.code : null)
    setMapAdminLevel('desa')
    setAdminSearchTerm('')
  }

  useEffect(() => {
    const nextParams = new URLSearchParams()
    if (selectedRegionCode) nextParams.set('region', selectedRegionCode)
    if (activeForecastDate) nextParams.set('date', activeForecastDate)
    nextParams.set('hazard', hazardType)
    if (nextParams.toString() !== searchParams.toString()) {
      setSearchParams(nextParams, { replace: true })
    }
  }, [selectedRegionCode, activeForecastDate, hazardType, searchParams, setSearchParams])

  const toggleFavorite = (regionCode) => {
    const nextCodes = favoriteState.codes.includes(regionCode)
      ? favoriteState.codes.filter((code) => code !== regionCode)
      : [...favoriteState.codes, regionCode]
    const error = saveFavoriteRegions(getBrowserStorage(), nextCodes)
    setFavoriteState({
      codes: error ? favoriteState.codes : nextCodes,
      removedCount: favoriteState.removedCount,
      error,
    })
  }

  const locateCurrentRegion = () => {
    setLocationMessage('')
    setLocationError(false)

    if (!navigator.geolocation) {
      setLocationMessage('Browser ini tidak menyediakan lokasi perangkat.')
      setLocationError(true)
      return
    }

    if (!geoData?.features?.length) {
      setLocationMessage('Batas wilayah belum tersedia untuk menentukan lokasi secara aman.')
      setLocationError(true)
      return
    }

    setIsLocating(true)

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setIsLocating(false)

        const accuracy = coords.accuracy

        if (
          typeof accuracy !== 'number' ||
          !Number.isFinite(accuracy) ||
          accuracy > 5000
        ) {
          setLocationMessage(
            'Lokasi perangkat kurang akurat (lebih dari 5 km). Pilih wilayah secara manual.'
          )
          setLocationError(true)
          return
        }

        const feature = findRegionAtCoordinates(
          geoData.features,
          coords.latitude,
          coords.longitude,
        )

        if (!feature) {
          setLocationMessage(
            'Lokasi perangkat berada di luar batas Sumatera Utara.'
          )
          setLocationError(true)
          return
        }

        selectRegion(feature.properties?.CC_2 || null)

        setLocationMessage(
          `Wilayah ditemukan: ${formatGeoName(feature.properties)}. Akurasi sekitar ±${Math.round(accuracy)} meter.`
        )
      },
      (error) => {
        setIsLocating(false)

        setLocationMessage(
          error.code === error.PERMISSION_DENIED
            ? 'Izin lokasi ditolak. Anda tetap dapat memilih wilayah dari peta atau daftar.'
            : error.code === error.TIMEOUT
              ? 'Lokasi perangkat belum diperoleh. Silakan coba lagi.'
              : 'Lokasi perangkat tidak tersedia. Anda tetap dapat memilih wilayah secara manual.'
        )

        setLocationError(true)
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 20000,
      },
    )
  }

  const getScoreByFilter = useCallback((riskObj) => {
    if (hazardType === 'flood') return riskObj.floodScore
    if (hazardType === 'landslide') return riskObj.landslideScore
    return riskObj.overallScore
  }, [hazardType])

  const styleFeature = (feature) => {
    if (mapAdminLevel !== 'kabkota') {
      const selectedCode = mapAdminLevel === 'kecamatan'
        ? selectedKecamatanCode
        : selectedDesaCode
      const featureCode = mapAdminLevel === 'kecamatan'
        ? feature.properties?.PUM_KEC_CODE
        : feature.properties?.PUM_DESA_CODE
      const isSelected = selectedCode && selectedCode === featureCode
      const { forecast } = getLocalForecastForFeature(feature)
      const score = forecast
        ? hazardType === 'flood'
          ? forecast.floodScore
          : hazardType === 'landslide'
            ? forecast.landslideScore
            : Math.max(forecast.floodScore, forecast.landslideScore)
        : null
      const fillColor = !mapLayers.risk || score == null
        ? '#f8fafc'
        : getRiskMeta(score).color
      return {
        fillColor: mapLayers.risk && isSelected ? '#bfdbfe' : fillColor,
        weight: isSelected ? 2.2 : 1,
        opacity: 1,
        color: isSelected ? '#1d4ed8' : '#334155',
        fillOpacity: !mapLayers.risk
          ? (isSelected ? 0.2 : 0.04)
          : isSelected ? 0.58 : score == null ? 0.12 : 0.68,
      }
    }

    const risk = getRegionForecastRisk(
      riskForecasts,
      feature,
      activeForecastDate,
      hazardType,
      selectedDay,
    )
    const score = getScoreByFilter(risk)
    const { color } = getRiskMeta(score)
    const isSelected =
      selectedFeature &&
      selectedFeature.properties?.CC_2 === feature.properties?.CC_2

    return {
      fillColor: mapLayers.risk ? color : '#f8fafc',
      weight: isSelected ? 3 : 1.35,
      opacity: 1,
      color: isSelected ? '#0f172a' : '#ffffff',
      fillOpacity: mapLayers.risk ? (isSelected ? 0.84 : 0.78) : 0.04,
    }
  }

  const onEachFeature = (feature, layer) => {
    if (mapAdminLevel !== 'kabkota') {
      const properties = feature.properties || {}
      const isSubdistrict = properties.level === 'kecamatan'
      const name = isSubdistrict
        ? properties.NAME_3
        : `${properties.unitType || 'Desa/kelurahan'} ${properties.NAME_4 || ''}`.trim()
      const code = isSubdistrict ? properties.PUM_KEC_CODE : properties.PUM_DESA_CODE
      const { forecast } = getLocalForecastForFeature(feature)
      const tooltip = document.createElement('div')
      const title = document.createElement('strong')
      title.textContent = name
      const codeText = document.createElement('div')
      codeText.textContent = `Kode PUM BIG: ${code}`
      const riskText = document.createElement('div')
      riskText.textContent = forecast
        ? `Estimasi lokal: ${hazardType === 'flood'
          ? `${forecast.floodScore}/100 · ${forecast.floodLevel}`
          : hazardType === 'landslide'
            ? `${forecast.landslideScore}/100 · ${forecast.landslideLevel}`
            : `${Math.max(forecast.floodScore, forecast.landslideScore)}/100 · snapshot`}`
        : 'Skor risiko lokal belum tersedia.'
      tooltip.append(title, codeText, riskText)
      layer.bindTooltip(tooltip, { sticky: true })
      layer.on({
        click: () => {
          if (isSubdistrict) {
            setSelectedKecamatanCode(code)
            setSelectedDesaCode(null)
            setMapAdminLevel('desa')
          } else {
            setSelectedDesaCode(code)
          }
        },
        mouseover: (event) => {
          event.target.setStyle({ weight: 2, fillOpacity: 0.65 })
        },
        mouseout: (event) => {
          event.target.setStyle(styleFeature(feature))
        },
      })
      return
    }

    const risk = getRegionForecastRisk(
      riskForecasts,
      feature,
      activeForecastDate,
      hazardType,
      selectedDay,
    )
    if (mapLayers.risk) {
      const score = getScoreByFilter(risk)
      const { level } = getRiskMeta(score)
      layer.bindTooltip(
        `<div style="font-family:sans-serif;font-size:12px;">
          <strong>${risk.name}</strong><br/>
          Risiko: <b>${level}</b> (${score}/100)
        </div>`,
        { sticky: true }
      )
    } else {
      layer.bindTooltip(risk.name, { sticky: true })
    }

    layer.on({
      click: () => selectRegion(feature.properties?.CC_2 || null),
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
      activeForecastDate,
      hazardType,
      selectedDay,
    )
  }, [selectedFeature, selectedDay, riskForecasts, hazardType, activeForecastDate])

  const selectedCameraCoverage = useMemo(
    () => getCameraCoverage(
      selectedRiskData?.code || selectedRiskData?.regionCode,
      publicCameras,
      PUBLIC_CAMERA_REGISTRY.portals,
    ),
    [publicCameras, selectedRiskData],
  )

  const topRisks = useMemo(
    () => regionOptions
      .map((region) => ({
        ...region,
        risk: getRegionForecastRisk(
          riskForecasts,
          region.feature,
          activeForecastDate,
          hazardType,
          selectedDay,
        ),
      }))
      .sort((left, right) => getScoreByFilter(right.risk) - getScoreByFilter(left.risk))
      .slice(0, 5),
    [regionOptions, riskForecasts, selectedDay, hazardType, activeForecastDate, getScoreByFilter],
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

  const selectedDayLabel = activeDayTab.label || 'Hari Ini'
  const selectedDateRisks = riskForecasts.filter(
    (risk) => risk.forecastDate === activeForecastDate,
  )
  const expectedRegionCodes = useMemo(() => REGIONS.map((region) => region.code), [])
  const isWaitingForRisk = riskApiLoading && !isUsingCachedData
  const forecastState = getForecastState(
    selectedDateRisks,
    expectedRegionCodes,
    isWaitingForRisk,
    isUsingCachedData ? null : riskApiError,
  )
    let dataModeLabel = isUsingCachedData
    ? 'Data terakhir tersimpan di perangkat · bukan data live'
    : {
        loading: 'Memuat data prakiraan…',
        live: 'Live · formula-v1 · Open-Meteo',
        fallback: 'Data tersimpan · diperbarui berkala',
        partial: 'Data parsial · pasangan wilayah/bahaya yang tidak lengkap memakai simulasi',
        empty: 'Simulasi · API belum menyediakan prakiraan untuk tanggal ini',
        error: 'Error API · peta memakai simulasi lokal',
        simulation: 'Simulasi · angka bukan prakiraan aktual',
      }[forecastState]

  const latestGeneratedAt = selectedDateRisks
    .map((risk) => risk.generatedAt)
    .filter(Boolean)
    .sort((left, right) =>
      new Date(right).getTime() - new Date(left).getTime()
    )[0]

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setCurrentTime(Date.now())
    }, 0)
    const intervalId = window.setInterval(() => setCurrentTime(Date.now()), 60 * 1000)

    return () => {
      window.clearTimeout(timeoutId)
      window.clearInterval(intervalId)
    }
  }, [latestGeneratedAt])

  const dataAgeMs = latestGeneratedAt && currentTime !== null
    ? currentTime - new Date(latestGeneratedAt).getTime()
    : null

  const hasRealForecastData = ['live', 'fallback'].includes(forecastState)
  const isStaleLiveData =
    hasRealForecastData &&
    currentTime !== null &&
    (dataAgeMs === null || dataAgeMs < 0 || dataAgeMs > 12 * 60 * 60 * 1000)

  if (isStaleLiveData) {
    dataModeLabel =
      'Data prakiraan tersedia · pembaruan terakhir lebih dari 12 jam lalu'
  }

  const updatedAtLabel = formatGeneratedAt(latestGeneratedAt)

  const selectedStatusLabel = isUsingCachedData
    ? (isBrowserOnline ? 'Data tersimpan di perangkat' : 'Offline · data tersimpan')
    : isStaleLiveData
      ? 'Data tersimpan (lama)'
      : forecastState === 'live'
        ? 'Live'
        : forecastState === 'fallback'
          ? 'Data tersimpan'
          : forecastState === 'error'
            ? 'Error · simulasi'
            : forecastState === 'loading'
              ? 'Memuat'
              : forecastState === 'partial'
                ? 'Parsial · simulasi'
                : 'Simulasi'

  const highestRiskRegion = hasRealForecastData
    ? topRisks.find((item) => item.risk.dataStatus !== 'simulation') || null
    : null
  const highestRiskScore = highestRiskRegion
    ? getScoreByFilter(highestRiskRegion.risk)
    : null
  const highestRainfallRecord = hasRealForecastData
    ? riskForecasts
      .filter((record) => (
        record.forecastDate === activeForecastDate
        && record.dataStatus !== 'simulation'
        && Number.isFinite(record.rainfall7dMm)
        && record.rainfall7dMm >= 0
      ))
      .sort((left, right) => right.rainfall7dMm - left.rainfall7dMm)[0] || null
    : null
  const browserNotificationStatus = typeof Notification === 'undefined'
    ? 'Notifikasi browser tidak didukung pada browser ini.'
    : Notification.permission === 'granted'
      ? 'Izin diberikan; wilayah pantauan tetap perlu diatur.'
      : Notification.permission === 'denied'
        ? 'Izin notifikasi diblokir di pengaturan browser.'
        : 'Belum diaktifkan; izin hanya diminta setelah Anda memilih.'

  const heroMapPoints = topRisks.map((item) => ({
    code: item.code,
    shortName: item.name.replace(/^(Kab\.|Kota)\s+/, ''),
    score: hasRealForecastData && item.risk.dataStatus !== 'simulation'
      ? getScoreByFilter(item.risk)
      : null,
  }))
  const cacheSavedAtLabel = formatGeneratedAt(riskCacheSavedAt)
  const mapLegendVisibility = getMapLegendVisibility(mapLayers, mapAdminLevel)
  const hasMapLegend = mapLegendVisibility.risk
    || mapLegendVisibility.reports
    || mapLegendVisibility.cameras
    || mapLegendVisibility.evacuation
    || mapLegendVisibility.administrative

  const navigationPanel = selectedRegionCode && mapAdminLevel !== 'kabkota' ? (
    <div
      className="ss-panel border border-slate-200 bg-white/95 p-4 text-xs shadow-xl"
      aria-label="Navigasi tingkat wilayah"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
            Navigasi wilayah
          </p>
          <h3 className="mt-1 text-base font-bold leading-tight text-slate-900">
            {mapAdminLevel === 'kabkota'
              ? selectedRegion?.name || formatGeoName(selectedFeature?.properties)
              : mapAdminLevel === 'kecamatan'
                ? `${selectedRegion?.name || 'Wilayah'} · Kecamatan`
                : `${selectedRegion?.name || 'Wilayah'} · ${selectedKecamatanFeature?.properties?.NAME_3 || 'Desa/kelurahan'}`}
          </h3>
          <p className="mt-1 text-[11px] text-slate-500">
            Jelajahi batas administrasi Sumatera Utara
          </p>
        </div>
        <span className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1.5 font-bold text-slate-700">
          {mapAdminLevel === 'kecamatan' ? 'LEVEL 2' : 'LEVEL 3'}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-1.5">
        {[
          { id: 'kabkota', label: 'Kabupaten' },
          { id: 'kecamatan', label: 'Kecamatan' },
          { id: 'desa', label: 'Desa' },
        ].map((level, index) => {
          const activeIndex = mapAdminLevel === 'kecamatan' ? 1 : 2
          const isActive = index === activeIndex
          const isPassed = index < activeIndex

          return (
            <div
              key={level.id}
              className={`rounded-lg px-2 py-2 text-center text-[10px] font-semibold ${
                isActive
                  ? 'bg-slate-900 text-white'
                  : isPassed
                    ? 'bg-slate-100 text-slate-600'
                    : 'bg-slate-50 text-slate-400'
              }`}
            >
              {level.label}
            </div>
          )
        })}
      </div>

      <div className="mt-3 flex flex-col gap-2">
        <button
          type="button"
          onClick={returnToParentMap}
          className="flex min-h-11 w-full items-center justify-center gap-2 ss-input bg-slate-900 px-3 font-semibold text-white transition hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A4D33]"
        >
          <span aria-hidden="true">←</span>
          {mapAdminLevel === 'desa' ? 'Kembali ke kecamatan' : 'Kembali ke kabupaten/kota'}
        </button>
        <button
          type="button"
          onClick={() => selectRegion(null)}
          className="min-h-11 w-full ss-input border border-slate-200 bg-white px-3 font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A4D33]"
        >
          Lihat seluruh peta Sumatera Utara
        </button>
      </div>

      <div className="mt-3 ss-input bg-slate-50 p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="font-bold text-slate-800">Informasi batas wilayah</p>
          <span className="rounded-md bg-white px-2 py-1 text-[10px] font-semibold text-slate-500">
            BIG · 2026
          </span>
        </div>
        <p className="mt-1.5 leading-relaxed text-slate-600">
          Sumber batas: BIG, BATAS_DESAKEL_AR Edisi Juni 2026.
          {localRiskData
            ? ' Warna peta menunjukkan estimasi risiko lokal snapshot.'
            : ' Skor risiko lokal belum tersedia.'}
        </p>
        <a
          className="mt-2 inline-block font-semibold text-blue-700 underline underline-offset-2 hover:text-blue-900"
          href="https://data.go.id/dataset/dataset/batas_desakel_ar"
          target="_blank"
          rel="noreferrer"
        >
          Lihat sumber data BIG ↗
        </a>
      </div>

      {(adminGeoLoading || localRiskLoading) && (
        <div className="mt-3 space-y-2 ss-input border border-blue-100 bg-blue-50 p-3">
          {adminGeoLoading && mapAdminLevel !== 'kabkota' && (
            <p className="text-blue-800" role="status">
              Memuat batas administrasi...
            </p>
          )}
          {localRiskLoading && (
            <p className="text-blue-800" role="status">
              Memuat skor risiko lokal...
            </p>
          )}
        </div>
      )}

      {adminGeoError && mapAdminLevel !== 'kabkota' && (
        <div className="mt-3 ss-input border border-red-200 bg-red-50 p-3 text-red-800" role="alert">
          <p className="font-semibold">Batas wilayah gagal dimuat</p>
          <p className="mt-1">{adminGeoError}</p>
          <button
            type="button"
            onClick={retryAdminGeoJson}
            className="mt-2 min-h-11 rounded-lg border border-red-300 bg-white px-3 font-semibold hover:bg-red-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A4D33]"
          >
            Coba muat ulang
          </button>
        </div>
      )}

      {localRiskError && (
        <div className="mt-3 ss-input border border-red-200 bg-red-50 p-3 text-red-800" role="alert">
          <p className="font-semibold">Skor risiko lokal gagal dimuat</p>
          <p className="mt-1">{localRiskError}</p>
          <button
            type="button"
            onClick={retryLocalRisk}
            className="mt-2 min-h-11 rounded-lg border border-red-300 bg-white px-3 font-semibold hover:bg-red-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A4D33]"
          >
            Coba lagi skor lokal
          </button>
        </div>
      )}

      {localRiskData && (
        <div className="mt-3 border-t border-slate-200 pt-3">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="local-admin-search" className="font-bold text-slate-800">
              Cari kecamatan atau desa
            </label>
            <span className="text-[10px] text-slate-500">
              {adminSearchResults.length} hasil
            </span>
          </div>
          <input
            id="local-admin-search"
            type="search"
            value={adminSearchTerm}
            onChange={(event) => setAdminSearchTerm(event.target.value)}
            placeholder="Ketik nama wilayah..."
            className="mt-2 min-h-11 w-full ss-input border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A4D33]"
          />
          {adminSearchResults.length > 0 && (
            <ul className="mt-2 max-h-48 overflow-y-auto ss-input border border-slate-200">
              {adminSearchResults.map((feature) => (
                <li key={feature.code}>
                  <button
                    type="button"
                    onClick={() => selectAdminSearchResult(feature)}
                    className="min-h-12 w-full border-b border-slate-100 px-3 py-2 text-left transition last:border-b-0 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A4D33]"
                  >
                    <span className="block font-semibold text-slate-900">
                      {feature.name}
                    </span>
                    <span className="mt-0.5 block text-[10px] text-slate-500">
                      {feature.level === 'kecamatan' ? 'Kecamatan' : feature.unitType}
                      {feature.parentKecamatanName ? ` · ${feature.parentKecamatanName}` : ''}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {adminSearchTerm.trim() && adminSearchResults.length === 0 && (
            <p className="mt-2 rounded-lg bg-slate-50 p-3 text-center text-slate-500">
              Wilayah tidak ditemukan.
            </p>
          )}
        </div>
      )}
    </div>
  ) : null

  return (
    <div className="min-w-0 flex-1 bg-white">
      <section
        aria-labelledby="home-hero-title"
        className="relative isolate overflow-hidden bg-black px-5 py-12 text-white sm:px-8 sm:py-16 lg:py-20"
        onMouseEnter={() => setHeroPaused(true)}
        onMouseLeave={() => setHeroPaused(false)}
        onFocus={() => setHeroPaused(true)}
        onBlur={() => setHeroPaused(false)}
      >
        <HeroSlideshowBackground index={heroSlideshow.index} />
        <div className="relative mx-auto grid max-w-[1240px] items-center gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12">
          <div className="max-w-3xl">
            <p className="inline-flex min-h-9 items-center gap-2 ss-tag border border-white/25 bg-black/35 px-4 text-xs font-semibold text-white backdrop-blur-sm">
              <span className="h-2 w-2 rotate-45 bg-[#B7F34A]" aria-hidden="true" />
              {REGIONS.length} kabupaten/kota · informasi kewaspadaan
            </p>
            <div key={heroSlideshow.index} className="hero-copy">
              <h1
                id="home-hero-title"
                className="mt-5 min-h-[2.2em] text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl"
              >
                {HERO_SLIDES[heroSlideshow.index].titleBefore}
                <span className="text-[#B7F34A]">
                  {HERO_SLIDES[heroSlideshow.index].titleHighlight}
                </span>
                {HERO_SLIDES[heroSlideshow.index].titleAfter}
              </h1>
              <p className="mt-5 min-h-[4.5em] max-w-2xl text-base leading-relaxed text-white sm:min-h-[3.4em] sm:text-lg">
                {HERO_SLIDES[heroSlideshow.index].description}
              </p>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => document.getElementById('peta-kewaspadaan')?.scrollIntoView({ behavior: 'smooth' })}
                className="inline-flex min-h-12 items-center gap-3 ss-btn ss-liquid ss-liquid-lime bg-[#B7F34A] py-1.5 pl-5 pr-1.5 font-bold text-[#063B2A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
              >
                Lihat Peta Kewaspadaan
                <span className="flex h-9 w-9 items-center justify-center ss-icon bg-[#063B2A] text-white">
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </span>
              </button>
              {onOpenNotifications && (
                <button
                  type="button"
                  onClick={onOpenNotifications}
                  className="inline-flex min-h-12 items-center gap-2 ss-btn ss-liquid ss-liquid-ghost border border-white/30 px-5 font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#B7F34A]"
                >
                  <BellRing className="h-4 w-4 text-[#B7F34A]" aria-hidden="true" />
                  Atur peringatan
                </button>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <p
                className="inline-flex min-h-9 items-center ss-tag ss-chip-hover border border-white/20 bg-black/35 px-4 text-xs font-medium text-[#E8F8E9] backdrop-blur-sm"
                aria-live="off"
              >
                {HERO_SLIDES[heroSlideshow.index].caption}
              </p>
              <span className="flex items-center gap-1.5" role="group" aria-label="Pilih gambar latar">
                {HERO_SLIDES.map((slide, slideIndex) => (
                  <button
                    key={slide.src}
                    type="button"
                    onClick={() => heroSlideshow.setIndex(slideIndex)}
                    aria-label={`Gambar ${slideIndex + 1}: ${slide.caption}`}
                    aria-current={slideIndex === heroSlideshow.index}
                    className={`h-2.5 ss-btn transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B7F34A] ${
                      slideIndex === heroSlideshow.index
                        ? 'w-7 bg-[#B7F34A]'
                        : 'w-2.5 bg-white/40 hover:bg-white/70'
                    }`}
                  />
                ))}
              </span>
            </div>

            <div
              className="mt-8 flex max-w-xl items-center gap-3 ss-panel border border-white/20 bg-black/35 p-3.5 backdrop-blur-sm"
              role="status"
              aria-live="polite"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center ss-icon bg-[#B7F34A] text-[#063B2A]">
                <BellRing className="h-5 w-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[#B7F34A]">
                  Status notifikasi browser
                </span>
                <span className="mt-1 block text-sm leading-relaxed text-white">
                  {browserNotificationStatus}
                </span>
              </span>
            </div>
          </div>

          <HeroMapCard
            geoData={geoData}
            points={heroMapPoints}
            statusLabel={selectedStatusLabel}
            isLive={forecastState === 'live' && !isStaleLiveData && !isUsingCachedData}
          />
        </div>
      </section>

      <section aria-label="Pesan kesiapsiagaan" className="overflow-hidden bg-[#B7F34A] text-[#063B2A]">
        <div className="risk-ticker-track flex w-max items-center py-3.5" aria-live="off">
          {[0, 1].map((copy) => (
            <div
              key={copy}
              className="flex shrink-0 items-center gap-6 px-4 text-sm font-bold sm:gap-9 sm:px-6"
              aria-hidden={copy === 1}
            >
              {[
                `${REGIONS.length} kabupaten/kota`,
                'Indeks 0–100, bukan probabilitas',
                'Periksa informasi resmi BMKG dan BPBD',
                'Siapkan keluarga sebelum keadaan darurat',
              ].map((message) => (
                <span key={message} className="inline-flex items-center gap-6 sm:gap-9">
                  {message}
                  <span aria-hidden="true" className="text-lg">✳</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </section>

      <section
        id="peta-kewaspadaan"
        aria-labelledby="map-section-title"
        className="bg-white px-4 py-12 sm:px-7 sm:py-16"
      >
        <div className="mx-auto max-w-[1240px]">
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="inline-flex min-h-8 items-center gap-2 ss-tag border border-[#DCE5DE] bg-[#EFFAF2] px-3 text-xs font-semibold text-[#1F4F3D]">
                <span className="h-1.5 w-1.5 rotate-45 bg-[#0A4D33]" aria-hidden="true" />
                Peta kewaspadaan kabupaten/kota
              </p>
              <h2
                id="map-section-title"
                className="mt-3 text-3xl font-bold tracking-tight text-[#063B2A] sm:text-4xl"
              >
                Pantau kondisi wilayah
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#4A5D54] sm:text-base">
                Pilih jenis risiko, tanggal prakiraan, dan lapisan informasi untuk melihat data
                yang tersedia di setiap wilayah.
              </p>
            </div>
            <span className="inline-flex min-h-10 shrink-0 items-center ss-btn border border-[#DCE5DE] bg-[#EFFAF2] px-4 text-sm font-semibold text-[#1F4F3D]">
              {REGIONS.length} kabupaten/kota
            </span>
          </div>

          <div className="ss-card border border-[#DCE5DE] bg-[#EFFAF2] p-2 shadow-[0_12px_36px_rgba(6,59,42,0.08)] sm:p-3">
            <div className="relative isolate h-[min(88dvh,60rem)] min-h-[56rem] overflow-hidden ss-card-alt border border-[#DCE5DE] bg-[#E6F0E8] sm:h-[min(84dvh,55rem)] sm:min-h-[44rem] lg:h-[min(82dvh,54rem)] lg:min-h-[42rem]">
      {geoLoadError && (
        <div
          className="absolute top-40 left-4 right-4 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-[1200] bg-red-50 text-red-900 border border-red-300 p-3 ss-input shadow-lg text-xs sm:text-sm"
          role="alert"
        >
          <p>{geoLoadError} Data skor tetap bisa dibaca, tetapi peta wilayah belum tersedia.</p>
          <button
            type="button"
            onClick={retryGeoJson}
            className="mt-2 min-h-11 px-3 rounded-lg bg-red-800 text-white font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A4D33]"
          >
            Coba muat peta lagi
          </button>
        </div>
      )}
      {geoLoading && !geoData && (
        <div
          className="absolute top-40 left-4 right-4 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-[1200] bg-white/95 text-slate-800 border border-slate-200 px-4 py-3 ss-input shadow-lg text-xs sm:text-sm"
          role="status"
          aria-live="polite"
        >
          Memuat batas wilayah…
        </div>
      )}

      {/* Floating Control Bar */}
      <div className={`absolute top-3 left-3 right-3 z-[1200] flex flex-col sm:flex-row sm:flex-wrap items-start gap-2.5 pointer-events-none ${
        selectedRiskData
          ? 'sm:top-4 sm:left-4 sm:right-4 md:right-[calc(min(27rem,40vw)+1rem)]'
          : 'sm:top-4 sm:left-4 sm:right-4'
      }`}>

        {/* Pencarian Wilayah */}
        <div className="pointer-events-auto relative flex min-h-12 w-full items-center ss-btn border border-[#DCE5DE] bg-[#EFFAF2]/95 px-4 shadow-md backdrop-blur sm:w-72">
          <Search className="mr-2 h-4 w-4 shrink-0 text-[#4A5D54]" />
          <select
            className="min-h-12 w-full cursor-pointer bg-transparent text-sm font-medium text-[#1F4F3D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A4D33]"
            value={selectedFeature?.properties?.CC_2 || ''}
            aria-label="Cari kabupaten atau kota"
            onChange={(e) => {
              const found = regionOptions.find((r) => r.code === e.target.value)
              if (found) selectRegion(found.code)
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

        {/* Tanggal Prakiraan */}
        <div
          className="pointer-events-auto flex w-full items-center gap-1 ss-btn border border-[#DCE5DE] bg-white/95 p-1 shadow-md backdrop-blur sm:w-auto"
          role="group"
          aria-label="Pilih tanggal prakiraan"
        >
          {dayTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedForecastDate(tab.date)}
              aria-pressed={selectedDay === tab.id}
              aria-label={`Tampilkan ${tab.label}, ${tab.date}`}
              className={`min-h-11 flex-1 ss-btn ss-liquid px-3 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A4D33] sm:flex-none sm:text-sm ${
                selectedDay === tab.id
                  ? 'bg-[#063B2A] text-white'
                  : 'text-[#4A5D54] hover:bg-[#EFFAF2]'
              }`}
            >
              <span className="block">{tab.label}</span>
              <span className="block text-[10px] font-medium opacity-80">{formatForecastDate(tab.date)}</span>
            </button>
          ))}
        </div>

        {/* Filter Jenis Bencana */}
        <div
          className="pointer-events-auto flex w-full items-center gap-1 ss-btn border border-[#DCE5DE] bg-white/95 p-1 shadow-md backdrop-blur sm:w-auto"
          role="group"
          aria-label="Filter jenis risiko"
        >
          {[
            { id: 'all', label: 'Semua Risiko' },
            { id: 'flood', label: 'Banjir' },
            { id: 'landslide', label: 'Longsor' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setHazardType(item.id)}
              aria-pressed={hazardType === item.id}
              className={`min-h-11 flex-1 ss-btn ss-liquid px-3 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A4D33] sm:flex-none sm:text-sm ${
                hazardType === item.id
                  ? 'bg-[#0A4D33] text-white'
                  : 'text-[#4A5D54] hover:bg-[#EFFAF2]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div
          className="pointer-events-auto grid w-full grid-cols-4 gap-1 ss-btn border border-[#DCE5DE] bg-white/95 p-1 shadow-md backdrop-blur sm:w-auto"
          role="group"
          aria-label="Filter lapisan peta"
        >
          {MAP_LAYERS.map((layer) => (
            <button
              key={layer.id}
              type="button"
              aria-pressed={mapLayers[layer.id]}
              onClick={() => setMapLayers((current) => (
                toggleMapLayerVisibility(current, layer.id)
              ))}
              className={`min-h-11 min-w-0 ss-btn ss-liquid px-1.5 text-[10px] font-semibold leading-tight focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A4D33] sm:px-3 sm:text-xs ${
                mapLayers[layer.id]
                  ? 'bg-[#063B2A] text-white'
                  : 'text-[#4A5D54] hover:bg-[#EFFAF2]'
              }`}
            >
              {layer.label}
            </button>
          ))}
        </div>

        {/* Menu Alat Peta */}
        <details ref={mapToolsRef} className={`pointer-events-auto relative w-full sm:w-auto ${selectedRiskData ? 'hidden sm:block' : ''}`}>
          <summary className="inline-flex min-h-11 cursor-pointer select-none items-center justify-center gap-2 ss-btn border border-[#DCE5DE] bg-white/95 px-4 text-sm font-semibold text-[#1F4F3D] shadow-md backdrop-blur ss-liquid hover:bg-[#EFFAF2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A4D33]">
            <MapPin className="w-4 h-4" />
            Alat Peta
            <span className="text-xs text-slate-400">⌄</span>
          </summary>

          <div className="absolute top-full left-0 mt-2 w-full sm:w-64 ss-input border border-slate-200 bg-white p-2 shadow-xl space-y-1">

            {/* Lokasi Saya */}
            <button
              type="button"
              onClick={locateCurrentRegion}
              disabled={isLocating}
              className="ss-menu-item w-full min-h-11 flex items-center gap-3 rounded-lg px-3 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A4D33]"
            >
              <MapPin className="w-4 h-4 shrink-0" />
              {isLocating ? 'Mencari lokasi...' : 'Gunakan lokasi saya'}
            </button>

            {/* Wilayah Favorit */}
            <details className="relative">
              <summary className="ss-menu-item list-none cursor-pointer min-h-11 flex items-center gap-3 rounded-lg px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A4D33]">
                <Star className="w-4 h-4 shrink-0" />
                Wilayah Saya ({favoriteRegions.length})
                <span className="ml-auto text-xs text-slate-400">⌄</span>
              </summary>

              <div className="mt-1 rounded-lg bg-slate-50 p-2">
                {favoriteState.error && (
                  <p role="alert" className="p-2 text-xs text-amber-900">{favoriteState.error}</p>
                )}

                {favoriteState.removedCount > 0 && (
                  <p className="p-2 text-xs text-slate-600">
                    {favoriteState.removedCount} wilayah tersimpan tidak dikenal dan diabaikan.
                  </p>
                )}

                {favoriteRegions.length === 0 ? (
                  <p className="p-2 text-xs text-slate-600">
                    Belum ada wilayah favorit. Pilih wilayah lalu simpan dari panel detail.
                  </p>
                ) : (
                  <ul aria-label="Wilayah favorit" className="max-h-48 overflow-y-auto">
                    {favoriteRegions.map((region) => (
                      <li key={region.code}>
                        <button
                          type="button"
                          onClick={() => selectRegion(region.code)}
                          className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-xs text-slate-800 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A4D33]"
                        >
                          <Star aria-hidden="true" className="h-4 w-4 fill-amber-400 text-amber-700" />
                          {region.name}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </details>

            <div className="border-t border-slate-100 pt-1">
              <button
                type="button"
                onClick={resetMapView}
                className="ss-menu-item w-full min-h-11 flex items-center gap-3 rounded-lg px-3 text-sm text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A4D33]"
              >
                <LocateFixed className="w-4 h-4 shrink-0" />
                Reset tampilan peta
              </button>
            </div>
          </div>
        </details>

        {/* Pesan Lokasi atau Tautan */}
        {(locationMessage || linkMessage) && (
          <div
            className={`pointer-events-auto w-full sm:w-auto ss-input border px-3 py-2 text-xs shadow-md ${
              locationError
                ? 'border-amber-300 bg-amber-50 text-amber-900'
                : 'border-slate-200 bg-white/95 text-slate-700'
            }`}
            role={locationError ? 'alert' : 'status'}
            aria-live="polite"
          >
            {locationMessage && <p>{locationMessage}</p>}
            {linkMessage && <p>{linkMessage}</p>}
          </div>
        )}
      </div>
        {hasMapLegend && <div
          className={`absolute bottom-3 left-3 sm:bottom-4 sm:left-4 z-[1000] max-h-[min(40vh,18rem)] overflow-y-auto w-[min(10rem,calc((100vw-2rem)/2))] ss-panel-alt border border-[#DCE5DE] bg-white/95 p-3 shadow-lg backdrop-blur sm:w-[min(14rem,calc(100vw-1.5rem))] ${
            isCameraPopupOpen ? 'max-sm:hidden' : ''
          }`}
          aria-label="Legenda lapisan peta"
        >
        {mapLegendVisibility.risk && (
          <>
            <div className="mb-2 flex items-center justify-between">
              <p className="font-bold text-sm text-[#063B2A]">Legenda Risiko</p>
              <span className="text-[10px] text-slate-500">Skor 0–100</span>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs text-slate-700">
                  <span className="h-3 w-3 rounded-sm bg-green-500" />
                  Rendah
                </span>
                <span className="text-xs font-semibold text-slate-600">0–25</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs text-slate-700">
                  <span className="h-3 w-3 rounded-sm bg-yellow-500" />
                  Sedang
                </span>
                <span className="text-xs font-semibold text-slate-600">26–50</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs text-slate-700">
                  <span className="h-3 w-3 rounded-sm bg-orange-500" />
                  Tinggi
                </span>
                <span className="text-xs font-semibold text-slate-600">51–75</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs text-slate-700">
                  <span className="h-3 w-3 rounded-sm bg-red-600" />
                  Sangat Tinggi
                </span>
                <span className="text-xs font-semibold text-slate-600">76–100</span>
              </div>
            </div>
          </>
        )}
        {mapLegendVisibility.administrative && (
          <div className="space-y-2">
            <p className="font-bold text-sm text-[#063B2A]">Catatan Peta Administratif</p>
            <p className="text-xs leading-relaxed text-slate-700">
              Sumber batas wilayah: Badan Informasi Geospasial (BIG),
              BATAS_DESAKEL_AR, Edisi Juni 2026.
            </p>
            <p className="text-xs leading-relaxed text-amber-800">
              Skor risiko kecamatan/desa belum tersedia. Batas wilayah tidak menunjukkan tingkat risiko.
            </p>
            {selectedRiskData && (
              <p className="text-xs text-slate-600">
                Indeks yang tersedia hanya untuk {selectedRiskData.name}.
              </p>
            )}
            <a
              className="inline-flex min-h-9 items-center font-semibold text-xs text-[#0A4D33] underline"
              href="https://data.go.id/dataset/dataset/batas_desakel_ar"
              target="_blank"
              rel="noreferrer"
            >
              Lihat metadata dataset BIG
            </a>
          </div>
        )}
        {mapLegendVisibility.reports && (
          <>
            <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-2 text-xs leading-relaxed text-slate-700">
              <p className="flex items-center gap-2">
                <span aria-hidden="true" className="relative inline-block h-8 w-7 shrink-0">
                  <span className="absolute left-1/2 top-0 h-3.5 w-5 -translate-x-1/2 border-2 border-sky-700 bg-sky-100" style={{ borderRadius: '2px 8px 2px 8px' }} />
                  <span className="absolute bottom-0.5 left-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-[-45deg] border-2 border-white bg-sky-700 shadow" style={{ borderRadius: '50% 50% 50% 2px' }} />
                </span>
                <span><strong>Banjir</strong> · bubble berisi foto pelapor</span>
              </p>
              <p className="flex items-center gap-2">
                <span aria-hidden="true" className="relative inline-block h-8 w-7 shrink-0">
                  <span className="absolute left-1/2 top-0 h-3.5 w-5 -translate-x-1/2 border-2 border-orange-700 bg-orange-100" style={{ borderRadius: '2px 8px 2px 8px' }} />
                  <span className="absolute bottom-0.5 left-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-[-45deg] border-2 border-white bg-orange-700 shadow" style={{ borderRadius: '50% 50% 50% 2px' }} />
                </span>
                <span><strong>Longsor</strong> · klik pin/bubble untuk detail · belum terverifikasi resmi</span>
              </p>
            </div>
            {reportLayerError && (
              <p className="mt-2 text-xs leading-relaxed text-red-700" role="alert">
                {reportLayerError}
              </p>
            )}
          </>
        )}
        {mapLegendVisibility.cameras && (
          <>
            <div className="mt-2 flex items-start gap-2 border-t border-slate-100 pt-2 text-xs leading-relaxed text-slate-700">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-white bg-sky-800 shadow">
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <path d="M4 7h3l1.5-2h7L17 7h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Zm8 2.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0 1.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4Z" fill="white" />
                </svg>
              </span>
              <span>{publicCameras.length} kamera kondisi jalan dari sumber publik di 6 wilayah (Medan, Pematangsiantar, Asahan, Karo, Langkat, Sibolga); bukan sensor bencana. Perbesar peta untuk melihat titik per titik.</span>
            </div>
            {cameraRegistryState.error && (
              <p className="mt-2 text-xs leading-relaxed text-red-700" role="alert">
                {cameraRegistryState.error}
              </p>
            )}
          </>
        )}
        {mapLegendVisibility.evacuation && (
          <div className="mt-2 flex items-start gap-2 border-t border-slate-100 pt-2 text-xs leading-relaxed text-slate-700">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[#B7F34A] bg-[#063B2A] shadow" style={{ borderRadius: '4px 14px 4px 14px' }}>
              <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 3 3 10h2v10h6v-6h2v6h6V10h2L12 3Z" fill="#B7F34A" /></svg>
            </span>
            <span>{EVACUATION_POINTS.length} titik pengungsian tercatat resmi pada bencana Nov–Des 2025 di 3 wilayah (Tapanuli Tengah, Langkat, Sibolga). Wilayah lain belum ada data terverifikasi; ikuti arahan BPBD/perangkat desa setempat.</span>
          </div>
        )}
      </div>}

      {/* Status Data */}
      {mapAdminLevel === 'kabkota' && (
        <div
          className={`absolute bottom-40 right-3 sm:right-4 z-[1000] w-[min(10rem,calc((100vw-2rem)/2))] ss-panel border border-[#DCE5DE] bg-white/95 p-3 shadow-lg backdrop-blur sm:w-[min(16rem,calc(100vw-1.5rem))] ${
            isCameraPopupOpen ? 'max-sm:hidden' : ''
          }`}
          role="status"
          aria-live="polite"
          aria-label="Status data risiko"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="font-bold text-sm text-[#063B2A]">Status Data</p>
            <span className={`ss-tag px-2 py-1 text-[10px] font-bold ${
              forecastState === 'live' && !isStaleLiveData
                ? 'bg-green-100 text-green-800'
                : forecastState === 'error'
                  ? 'bg-red-100 text-red-800'
                  : 'bg-amber-100 text-amber-800'
            }`}>
              {selectedStatusLabel}
            </span>
          </div>

          <p className="text-xs leading-relaxed text-slate-700">
            {dataModeLabel}
          </p>

          {updatedAtLabel && (
            <p className="mt-1 text-[10px] text-slate-500">
              Diperbarui: {updatedAtLabel} WIB
            </p>
          )}

          {isUsingCachedData && cacheSavedAtLabel && (
            <p className="mt-1 text-[10px] text-slate-500">
              Tersimpan di perangkat: {cacheSavedAtLabel} WIB
            </p>
          )}

          {riskRefreshWarning && (
            <p className="mt-2 rounded-lg bg-amber-50 p-2 text-[10px] leading-relaxed text-amber-900" role="status">
              {riskRefreshWarning}
            </p>
          )}

          {riskCacheWarning && (
            <p className="mt-2 rounded-lg bg-amber-50 p-2 text-[10px] leading-relaxed text-amber-900">
              {riskCacheWarning}
            </p>
          )}

          {forecastState === 'error' && (
            <div className="mt-2" role="alert">
              <p className="text-[10px] leading-relaxed text-red-800">{riskApiError}</p>
            </div>
          )}

          {forecastState === 'empty' && (
            <p className="mt-2 text-[10px] leading-relaxed text-slate-600">
              Tidak ada skor API untuk tanggal ini; nilai peta merupakan simulasi.
            </p>
          )}

          {(isUsingCachedData || forecastState === 'error') && (
            <button
              type="button"
              onClick={retryRiskRequest}
              disabled={riskApiLoading}
              className="mt-2 min-h-11 w-full ss-btn bg-[#063B2A] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0A4D33] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A4D33]"
            >
              {riskApiLoading ? 'Memeriksa koneksi...' : 'Coba ambil data terbaru'}
            </button>
          )}
        </div>
      )}
      {/* Top 5 Wilayah Berisiko */}
      {!selectedFeature && (
        <div className={`absolute right-3 left-auto top-[22rem] z-[1000] max-h-[min(20vh,12rem)] w-[min(19rem,calc(100vw-1.5rem))] overflow-y-auto ss-card border border-[#DCE5DE] bg-white/95 p-3.5 shadow-xl backdrop-blur sm:left-auto sm:right-4 sm:top-[18rem] sm:max-h-[55vh] 2xl:top-20 ${
          isCameraPopupOpen ? 'max-sm:hidden' : ''
        }`}>
          <div className="mb-3 flex items-start justify-between gap-2">
            <div>
              <p className="font-bold text-sm text-[#063B2A]">
                Top 5 Wilayah
              </p>
              <p className="mt-0.5 text-[10px] text-slate-500">
                Risiko tertinggi · {activeDayTab.label}
              </p>
            </div>
            <span className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600">
              {topRisks.length} Wilayah
            </span>
          </div>

          {forecastState !== 'live' && forecastState !== 'fallback' && !isWaitingForRisk && (
            <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2">
              <p className="text-[10px] leading-relaxed text-amber-900">
                Peringkat menggunakan nilai simulasi, bukan prakiraan risiko aktual.
              </p>
            </div>
          )}

          {isWaitingForRisk ? (
            <div className="flex items-center gap-2 py-4 text-xs text-slate-500" role="status">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-slate-700" />
              Memuat daftar wilayah...
            </div>
          ) : (
            <ol className="space-y-2" aria-label="Lima wilayah dengan skor tertinggi">
              {topRisks.map((item, index) => {
                const score = getScoreByFilter(item.risk)
                const riskMeta = getRiskMeta(score)

                const riskColor = score >= 76
                  ? 'bg-red-50 text-red-800 border-red-200'
                  : score >= 51
                    ? 'bg-orange-50 text-orange-800 border-orange-200'
                    : score >= 26
                      ? 'bg-yellow-50 text-yellow-800 border-yellow-200'
                      : 'bg-green-50 text-green-800 border-green-200'

                const rankColor = index === 0
                  ? 'bg-[#063B2A] text-white'
                  : 'bg-slate-100 text-slate-700'

                return (
                  <li key={item.code}>
                    <button
                      type="button"
                      onClick={() => selectRegion(item.code)}
                      aria-label={`${item.name}, ${riskMeta.level}, skor ${score} dari 100`}
                      className="group ss-lift-sm flex min-h-14 w-full items-center gap-3 ss-panel-alt border border-[#DCE5DE] bg-white px-2.5 py-2 text-left hover:border-[#1F4F3D] hover:bg-[#EFFAF2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A4D33]"
                    >
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${rankColor}`}>
                        {index + 1}
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold text-slate-800 group-hover:text-slate-950">
                          {item.name}
                        </span>
                        <span className="mt-1 block text-[10px] text-slate-500">
                          {riskMeta.level}
                        </span>
                      </span>

                      <span className={`shrink-0 rounded-lg border px-2 py-1.5 text-xs font-bold ${riskColor}`}>
                        {score}
                        <span className="ml-0.5 text-[9px] font-medium">/100</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ol>
          )}

          {!isWaitingForRisk && regionOptions.length > 0 && (
            <details className="mt-3 border-t border-slate-200 pt-2">
              <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-lg px-1 text-xs font-semibold text-[#1F4F3D] hover:text-[#063B2A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A4D33]">
                <span>Pilih dari semua {REGIONS.length} wilayah</span>
                <span className="text-slate-400">⌄</span>
              </summary>

              <ul className="max-h-48 divide-y divide-slate-100 overflow-y-auto" aria-label={`Daftar ${REGIONS.length} kabupaten dan kota`}>
                {regionOptions.map((region) => {
                  const score = getScoreByFilter(getRegionForecastRisk(
                    riskForecasts,
                    region.feature,
                    activeForecastDate,
                    hazardType,
                    selectedDay,
                  ))

                  const riskMeta = getRiskMeta(score)

                  return (
                    <li key={region.code}>
                      <button
                        type="button"
                        onClick={() => selectRegion(region.code)}
                        aria-label={`Pilih ${region.name}, ${riskMeta.level}, skor ${score} dari 100`}
                        className="flex min-h-11 w-full items-center justify-between gap-2 px-2 text-left text-xs hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A4D33]"
                      >
                        <span className="truncate text-slate-700">{region.name}</span>
                        <span className="shrink-0 font-semibold text-slate-600">
                          {score}/100
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </details>
          )}
        </div>
      )}
      {/* Panel Navigasi wilayah — desktop (overlay) */}
      {navigationPanel && (
        <div className="max-md:hidden">
          <div
            className="absolute bottom-24 left-3 right-3 sm:bottom-auto sm:left-auto sm:right-4 sm:top-4 sm:w-[min(23rem,calc(100vw-2rem))] z-[1200] max-h-[min(48vh,32rem)] overflow-y-auto shadow-xl backdrop-blur-md"
            aria-label="Navigasi tingkat wilayah"
          >
            {navigationPanel}
          </div>
        </div>
      )}

      {/* Panel Detail Wilayah — desktop saja (overlay kanan) */}
      {mapAdminLevel === 'kabkota' && (
        <div className="max-md:hidden">
          <RegionDetailPanel
            regionData={selectedRiskData}
            dayLabel={selectedDayLabel}
            hazardType={hazardType}
            trendData={riskTrend}
            isFavorite={Boolean(selectedRiskData && favoriteState.codes.includes(selectedRiskData.code))}
            onToggleFavorite={() => {
              if (selectedRiskData) toggleFavorite(selectedRiskData.code)
            }}
            isUsingCachedData={isUsingCachedData}
            cacheSavedAtLabel={cacheSavedAtLabel}
            isRefreshingRisk={riskApiLoading}
            onRetryRisk={retryRiskRequest}
            onViewAdministrativeDetail={openAdminMap}
            onReportSubmitted={handleCitizenReportSubmitted}
            cameras={selectedCameraCoverage.cameras}
            cameraPortal={selectedCameraCoverage.portal}
            onFocusCamera={focusCameraOnMap}
            onClose={() => selectRegion(null)}
          />
        </div>
      )}

      {mapAdminLevel !== 'kabkota' && selectedLocalFeature && selectedLocalForecast && (
        <div className="max-md:hidden">
          <AdministrativeDetailPanel
            feature={selectedLocalFeature}
            forecast={selectedLocalForecast}
            hazardType={hazardType}
            onClose={() => {
              if (mapAdminLevel === 'desa' && selectedDesaCode) {
                setSelectedDesaCode(null)
              } else {
                setMapAdminLevel('kecamatan')
                setSelectedKecamatanCode(null)
              }
            }}
          />
        </div>
      )}

      {/* Peta Leaflet */}
      <MapContainer
        center={sumutCenter}
        zoom={7}
        className="h-full w-full z-10"
        zoomControl={false}
        zoomAnimation={false}
        minZoom={2}
        maxZoom={19}
      >
        <ZoomControl position="topright" />
        <TileLayer
          attribution='Tiles &copy; Esri &mdash; Sources: Esri, TomTom, Garmin, FAO, NOAA, USGS, and the GIS User Community'
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}" maxNativeZoom={19} maxZoom={19}
        />
        {displayedGeoData && (
          <GeoJSON
            key={`${mapAdminLevel}-${selectedDay}-${hazardType}-${riskForecasts.length}-${mapLayers.risk}-${selectedRegionCode || 'none'}-${selectedKecamatanCode || 'none'}`}
            data={displayedGeoData}
            style={styleFeature}
            onEachFeature={onEachFeature}
          />
        )}
        <CitizenReportMapLayer
          visible={mapLayers.reports}
          refreshToken={reportRefreshToken}
          submittedReports={submittedReports}
          onLoadError={handleReportLayerError}
        />
        {mapLayers.cameras && !cameraRegistryState.error && (
          <PublicCameraMapLayer
            cameras={publicCameras}
            visible={mapLayers.cameras}
            mobileOverlayInset={MOBILE_MAP_OVERLAY_INSET}
            onPopupOpenChange={setIsCameraPopupOpen}
          />
        )}
        <EvacuationMapLayer visible={mapLayers.evacuation} />
        <MapFocusController target={cameraMapTarget} />
        <MapViewportController
          geoData={displayedGeoData}
          targetFeature={mapTargetFeature}
          resetToken={mapResetToken}
          targetMaxZoom={mapAdminLevel === 'desa' ? 12 : 11}
        />
      </MapContainer>
            </div>
          </div>

          {/* Panel Navigasi wilayah — mobile (in-flow di bawah peta) */}
          {navigationPanel && (
            <div className="md:hidden mb-4">
              {navigationPanel}
            </div>
          )}

          {/* Panel Detail Wilayah — mobile (in-flow di bawah peta) */}
          {mapAdminLevel === 'kabkota' && (
            <div className="md:hidden">
              <RegionDetailPanel
                regionData={selectedRiskData}
                dayLabel={selectedDayLabel}
                hazardType={hazardType}
                trendData={riskTrend}
                isFavorite={Boolean(selectedRiskData && favoriteState.codes.includes(selectedRiskData.code))}
                onToggleFavorite={() => {
                  if (selectedRiskData) toggleFavorite(selectedRiskData.code)
                }}
                isUsingCachedData={isUsingCachedData}
                cacheSavedAtLabel={cacheSavedAtLabel}
                isRefreshingRisk={riskApiLoading}
                onRetryRisk={retryRiskRequest}
                onViewAdministrativeDetail={openAdminMap}
                onReportSubmitted={handleCitizenReportSubmitted}
                cameras={selectedCameraCoverage.cameras}
                cameraPortal={selectedCameraCoverage.portal}
                onFocusCamera={focusCameraOnMap}
                onClose={() => selectRegion(null)}
              />
            </div>
          )}

          {mapAdminLevel !== 'kabkota' && selectedLocalFeature && selectedLocalForecast && (
            <div className="md:hidden">
              <AdministrativeDetailPanel
                feature={selectedLocalFeature}
                forecast={selectedLocalForecast}
                hazardType={hazardType}
                onClose={() => {
                  if (mapAdminLevel === 'desa' && selectedDesaCode) {
                    setSelectedDesaCode(null)
                  } else {
                    setMapAdminLevel('kecamatan')
                    setSelectedKecamatanCode(null)
                  }
                }}
              />
            </div>
          )}

          <div
            className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
            aria-label="Ringkasan data kewaspadaan"
          >
            <article className="ss-card ss-lift ss-reveal relative overflow-hidden bg-[#063B2A] p-5 text-white">
              <span aria-hidden="true" className="ss-stat-index absolute right-4 top-3 text-xs font-bold text-[#B7F34A]/70">01</span>
              <h3 className="ss-eyebrow flex items-center gap-2 text-[11px] font-bold text-[#B7F34A]">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Kewaspadaan tertinggi
              </h3>
              <p className="mt-5 text-4xl font-extrabold tracking-tight">
                {highestRiskRegion ? <CountUp value={highestRiskScore} /> : '—'}
                {highestRiskRegion && <span className="text-lg font-bold text-[#B7F34A]">/100</span>}
              </p>
              <p className="mt-2 border-t border-white/15 pt-2.5 text-xs leading-relaxed text-[#C9FCE3]">
                {highestRiskRegion
                  ? `${highestRiskRegion.name} · ${getRiskMeta(highestRiskScore).level}`
                  : 'Belum tersedia. Menunggu data prakiraan yang dapat digunakan.'}
              </p>
            </article>

            <article className="ss-card-alt ss-lift ss-reveal border border-[#DCE5DE] border-t-4 border-t-[#B7F34A] bg-white p-5" style={{ transitionDelay: '60ms' }}>
              <span aria-hidden="true" className="ss-stat-index float-right text-xs font-bold text-[#0A4D33]/50">02</span>
              <h3 className="ss-eyebrow flex items-center gap-2 text-[11px] font-bold text-[#0A4D33]">
                <CloudRain className="h-4 w-4" aria-hidden="true" />
                Hujan 7 hari tertinggi
              </h3>
              <p className="mt-5 text-4xl font-extrabold tracking-tight text-[#063B2A]">
                {highestRainfallRecord
                  ? <CountUp value={Number(highestRainfallRecord.rainfall7dMm)} decimals={1} />
                  : '—'}
                {highestRainfallRecord && <span className="text-lg font-bold text-[#0A4D33]"> mm</span>}
              </p>
              <p className="mt-2 border-t border-[#DCE5DE] pt-2.5 text-xs leading-relaxed text-[#4A5D54]">
                {highestRainfallRecord
                  ? `${highestRainfallRecord.regionName || 'Wilayah'} · data prakiraan`
                  : 'Belum tersedia. Akumulasi hanya ditampilkan jika data tersedia.'}
              </p>
            </article>

            <article className="ss-card ss-lift ss-reveal border-l-4 border-l-[#063B2A] bg-[#EFFAF2] p-5" style={{ transitionDelay: '120ms' }}>
              <span aria-hidden="true" className="ss-stat-index float-right text-xs font-bold text-[#0A4D33]/50">03</span>
              <h3 className="ss-eyebrow flex items-center gap-2 text-[11px] font-bold text-[#0A4D33]">
                <Clock3 className="h-4 w-4" aria-hidden="true" />
                Pembaruan terakhir
              </h3>
              <p className="mt-5 text-2xl font-extrabold leading-snug tracking-tight text-[#063B2A]">
                {updatedAtLabel ? `${updatedAtLabel} WIB` : 'Belum tersedia'}
              </p>
              <p className="mt-2 border-t border-[#063B2A]/10 pt-2.5 text-xs leading-relaxed text-[#4A5D54]">
                Waktu dari data prakiraan yang sedang dipilih. Halaman memperbarui data otomatis tiap 10 menit.
              </p>
            </article>

            <article className="ss-card-alt ss-lift ss-reveal border border-dashed border-[#0A4D33]/40 bg-white p-5" style={{ transitionDelay: '180ms' }}>
              <span aria-hidden="true" className="ss-stat-index float-right text-xs font-bold text-[#0A4D33]/50">04</span>
              <h3 className="ss-eyebrow flex items-center gap-2 text-[11px] font-bold text-[#0A4D33]">
                <Database className="h-4 w-4" aria-hidden="true" />
                Status data
              </h3>
              <p className="mt-5 text-2xl font-extrabold leading-snug tracking-tight text-[#063B2A]">{selectedStatusLabel}</p>
              <p className="mt-2 border-t border-[#DCE5DE] pt-2.5 text-xs leading-relaxed text-[#4A5D54]">{dataModeLabel}</p>
            </article>
          </div>

          <p className="mt-5 flex items-start gap-3 ss-panel-alt border border-[#DCE5DE] bg-[#EFFAF2] px-4 py-4 text-sm leading-relaxed text-[#1F4F3D]">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#0A4D33]" aria-hidden="true" />
            <span>
              Indeks kewaspadaan dinamis berskala kabupaten/kota, bukan persentase peluang kejadian
              dan bukan pengganti peringatan resmi BMKG, BNPB, atau BPBD.
            </span>
          </p>
        </div>
      </section>
    </div>
  )
}