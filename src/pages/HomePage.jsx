import { useState, useEffect, useMemo, useCallback } from 'react'
import { MapContainer, TileLayer, GeoJSON, ZoomControl, useMap } from 'react-leaflet'
import L from 'leaflet'
import { Calendar, LocateFixed, MapPin, Search, Star } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { getRiskMeta } from '../utils/riskHelpers'
import { formatGeoName } from '../data/mockRiskData'
import { REGIONS } from '../data/regions'
import { getRegionForecastRisk } from '../data/forecastRiskData'
import { getForecastState } from '../utils/forecastState'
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
import RegionDetailPanel from '../components/RegionDetailPanel'
import AdministrativeDetailPanel from '../components/AdministrativeDetailPanel'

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

function MapViewportController({ geoData, targetFeature, targetMaxZoom = 10 }) {
  const map = useMap()
  useEffect(() => {
    const feature = targetFeature || geoData
    if (!feature) return

    const bounds = L.geoJSON(feature).getBounds()
    if (bounds.isValid()) {
      map.fitBounds(bounds, {
        padding: targetFeature ? [50, 50] : [36, 36],
        maxZoom: targetFeature ? targetMaxZoom : 9,
        animate: false,
      })
    }
  }, [geoData, targetFeature, targetMaxZoom, map])
  return null
}

const sumutBounds = L.latLngBounds(
  L.latLng(-1.2, 96.5),
  L.latLng(5, 101)
)

export default function HomePage() {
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
  const [riskRetryCount, setRiskRetryCount] = useState(0)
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
  const cachedDates = useMemo(() => getSnapshotDates(riskForecasts), [riskForecasts])
  const dayTabs = useMemo(() => {
    if (isUsingCachedData && cachedDates.length > 0) {
      return cachedDates.slice(0, 3).map((date, index) => ({
        id: index,
        label: `Tersimpan ${index + 1}`,
        date,
      }))
    }
    return [
      { id: 0, label: 'Hari Ini', date: today },
      { id: 1, label: 'Besok', date: getJakartaDate(1) },
      { id: 2, label: 'Lusa', date: getJakartaDate(2) },
    ]
  }, [today, isUsingCachedData, cachedDates])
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
    const controller = new AbortController()
    let cancelled = false

    getRisks({ signal: controller.signal })
      .then((records) => {
        if (cancelled) return
        setRiskForecasts(records)
        setIsUsingCachedData(false)
        setRiskApiError(null)
        if (records.length > 0) {
          const result = saveRiskSnapshot(getBrowserStorage(), records)
          setRiskCacheSavedAt(result.savedAt)
          setRiskCacheWarning(result.error)
        }
        setRiskApiLoading(false)
      })
      .catch((error) => {
        if (cancelled) return
        const { snapshot, error: cacheError } = readRiskSnapshot(getBrowserStorage())
        if (snapshot) {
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
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [riskRetryCount])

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
    setRiskApiLoading(true)
    setRiskApiError(null)
    setRiskRetryCount((count) => count + 1)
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
    // Coordinates are matched against local boundaries only; they are not stored or sent.
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const feature = findRegionAtCoordinates(
          geoData.features,
          coords.latitude,
          coords.longitude,
        )
        setIsLocating(false)
        if (!feature) {
          setLocationMessage('Lokasi perangkat berada di luar batas Sumatera Utara.')
          setLocationError(true)
          return
        }
        selectRegion(feature.properties?.CC_2 || null)
        setLocationMessage(`Wilayah ditemukan: ${formatGeoName(feature.properties)}.`)
      },
      (error) => {
        setIsLocating(false)
        setLocationMessage(error.code === error.PERMISSION_DENIED
          ? 'Izin lokasi ditolak. Anda tetap dapat memilih wilayah dari peta atau daftar.'
          : error.code === error.TIMEOUT
            ? 'Lokasi perangkat belum diperoleh. Silakan coba lagi.'
            : 'Lokasi perangkat tidak tersedia. Anda tetap dapat memilih wilayah secara manual.')
        setLocationError(true)
      },
      { enableHighAccuracy: false, maximumAge: 60_000, timeout: 10_000 },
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
      const fillColor = score == null ? '#f8fafc' : getRiskMeta(score).color
      return {
        fillColor: isSelected ? '#bfdbfe' : fillColor,
        weight: isSelected ? 2 : 0.8,
        opacity: 1,
        color: isSelected ? '#1d4ed8' : '#475569',
        fillOpacity: isSelected ? 0.6 : score == null ? 0.2 : 0.58,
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
      fillColor: color,
      weight: isSelected ? 3 : 1.2,
      opacity: 1,
      color: isSelected ? '#0f172a' : '#ffffff',
      fillOpacity: isSelected ? 0.88 : 0.72,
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
  const dataModeLabel = isUsingCachedData
    ? 'Data terakhir tersimpan di perangkat · bukan data live'
    : {
    loading: 'Memuat data prakiraan…',
    live: 'Live · formula-v1 · Open-Meteo',
    fallback: 'Fallback tersimpan · periksa waktu pembaruan',
    partial: 'Data parsial · wilayah tanpa pasangan lengkap memakai simulasi',
    empty: 'Simulasi · API belum menyediakan prakiraan untuk tanggal ini',
    error: 'Error API · peta menampilkan simulasi lokal',
    simulation: 'Simulasi · angka bukan prakiraan aktual',
  }[forecastState]
  const latestGeneratedAt = selectedDateRisks
    .map((risk) => risk.generatedAt)
    .filter(Boolean)
    .sort((left, right) => new Date(right).getTime() - new Date(left).getTime())[0]
  const updatedAtLabel = formatGeneratedAt(latestGeneratedAt)
  const selectedStatusLabel = isUsingCachedData
    ? (isBrowserOnline ? 'Cache lokal · data lama' : 'Offline · cache lokal')
    : forecastState === 'live'
    ? 'Live'
    : forecastState === 'fallback'
      ? 'Fallback'
      : forecastState === 'error'
        ? 'Error · simulasi'
        : forecastState === 'loading'
          ? 'Memuat'
          : forecastState === 'partial'
            ? 'Parsial · simulasi'
            : 'Simulasi'
  const cacheSavedAtLabel = formatGeneratedAt(riskCacheSavedAt)

  return (
    <div className="relative flex-1 w-full h-full overflow-hidden">
      {geoLoadError && (
        <div
          className="absolute top-40 left-4 right-4 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-[1200] bg-red-50 text-red-900 border border-red-300 p-3 rounded-xl shadow-lg text-xs sm:text-sm"
          role="alert"
        >
          <p>{geoLoadError} Data skor tetap bisa dibaca, tetapi peta wilayah belum tersedia.</p>
          <button
            type="button"
            onClick={retryGeoJson}
            className="mt-2 min-h-11 px-3 rounded-lg bg-red-800 text-white font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
          >
            Coba muat peta lagi
          </button>
        </div>
      )}
      {geoLoading && !geoData && (
        <div
          className="absolute top-40 left-4 right-4 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-[1200] bg-white/95 text-slate-800 border border-slate-200 px-4 py-3 rounded-xl shadow-lg text-xs sm:text-sm"
          role="status"
          aria-live="polite"
        >
          Memuat batas wilayah…
        </div>
      )}

      {/* Floating Control Bar */}
      <div className="absolute top-3 left-3 right-3 sm:top-4 sm:left-4 sm:right-auto z-[1200] flex flex-row flex-wrap items-start sm:items-center gap-2 pointer-events-none">
        {/* Search Wilayah */}
        <div className="pointer-events-auto relative bg-white/95 backdrop-blur rounded-full shadow-lg border border-slate-200 flex items-center px-3 w-full min-h-11 sm:w-64">
          <Search className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
          <select
            className="bg-transparent text-xs sm:text-sm text-slate-700 font-medium w-full min-h-11 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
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

        <button
          type="button"
          onClick={locateCurrentRegion}
          disabled={isLocating}
          className="pointer-events-auto bg-white/95 backdrop-blur px-3 min-h-11 rounded-full shadow-lg border border-slate-200 flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
        >
          <MapPin className="w-4 h-4" />
          {isLocating ? 'Mencari lokasi…' : 'Gunakan lokasi saya'}
        </button>

        <details className="pointer-events-auto bg-white/95 backdrop-blur px-3 rounded-full shadow-lg border border-slate-200">
          <summary className="min-h-11 flex items-center gap-2 cursor-pointer text-xs sm:text-sm font-semibold text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500">
            <Star className="w-4 h-4" />
            Wilayah Saya ({favoriteRegions.length})
          </summary>
          <div className="absolute left-0 mt-1 w-full sm:w-64 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
            {favoriteState.error && <p role="alert" className="p-2 text-xs text-amber-900">{favoriteState.error}</p>}
            {favoriteState.removedCount > 0 && (
              <p className="p-2 text-xs text-slate-600">
                {favoriteState.removedCount} wilayah tersimpan tidak dikenal dan diabaikan.
              </p>
            )}
            {favoriteRegions.length === 0 ? (
              <p className="p-2 text-xs text-slate-600">Belum ada wilayah favorit. Pilih wilayah lalu simpan dari panel detail.</p>
            ) : (
              <ul aria-label="Wilayah favorit">
                {favoriteRegions.map((region) => (
                  <li key={region.code}>
                    <button
                      type="button"
                      onClick={() => selectRegion(region.code)}
                      className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-xs text-slate-800 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500"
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

        <button
          type="button"
          onClick={() => selectRegion(null)}
          className={`${selectedFeature ? 'hidden sm:flex' : 'flex'} pointer-events-auto bg-white/95 backdrop-blur px-3 min-h-11 rounded-full shadow-lg border border-slate-200 items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500`}
          aria-label="Kembali ke tampilan Sumatera Utara"
          title="Kembali ke tampilan Sumatera Utara"
        >
          <LocateFixed className="w-4 h-4" />
          <span>Reset peta</span>
        </button>

        {(locationMessage || linkMessage) && (
          <div
            className={`pointer-events-auto rounded-xl border px-3 py-2 text-xs shadow-lg ${
              locationError ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-slate-200 bg-white/95 text-slate-700'
            }`}
            role={locationError ? 'alert' : 'status'}
            aria-live="polite"
          >
            {locationMessage && <p>{locationMessage}</p>}
            {linkMessage && <p>{linkMessage}</p>}
          </div>
        )}

        {/* Tab Hari */}
        <div
          className="pointer-events-auto bg-white/95 backdrop-blur px-1.5 rounded-full shadow-lg border border-slate-200 flex items-center gap-1"
          role="group"
          aria-label="Pilih tanggal prakiraan"
        >
          <Calendar className="w-4 h-4 text-slate-500 ml-2 mr-1 hidden sm:block" />
          {dayTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSelectedForecastDate(tab.date)}
              aria-pressed={selectedDay === tab.id}
              aria-label={`Tampilkan ${tab.label}, ${tab.date}`}
              className={`px-3 min-h-11 rounded-full text-xs sm:text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 ${
                selectedDay === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span className="block">{tab.label}</span>
              <span className="block text-[10px] font-medium opacity-80">{formatForecastDate(tab.date)}</span>
            </button>
          ))}
        </div>

        {/* Filter Jenis Bencana */}
        <div
          className="pointer-events-auto bg-white/95 backdrop-blur px-1.5 rounded-full shadow-lg border border-slate-200 flex items-center gap-1"
          role="group"
          aria-label="Filter jenis risiko"
        >
          {[
            { id: 'all', label: 'Risiko Tertinggi' },
            { id: 'flood', label: 'Banjir' },
            { id: 'landslide', label: 'Longsor' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setHazardType(item.id)}
              aria-pressed={hazardType === item.id}
              className={`px-3 min-h-11 rounded-full text-xs sm:text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 ${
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
      <div
        className="absolute bottom-3 left-3 sm:bottom-5 sm:left-4 z-[1000] bg-white/95 backdrop-blur p-3 rounded-xl shadow-lg border border-slate-200 text-xs max-w-[min(16rem,calc(100vw-1.5rem))]"
        aria-label={mapAdminLevel === 'kabkota' ? 'Status dan legenda risiko' : 'Sumber dan cakupan peta administratif'}
      >
        {mapAdminLevel === 'kabkota' ? (
          <>
            <p className="font-bold text-slate-800 mb-1.5">Tingkat Risiko</p>
            <div className="space-y-1">
              <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-green-500 inline-block" /> Rendah (0–25)</div>
              <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-yellow-500 inline-block" /> Sedang (26–50)</div>
              <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-orange-500 inline-block" /> Tinggi (51–75)</div>
              <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-red-600 inline-block" /> Sangat Tinggi (76–100)</div>
            </div>
          </>
        ) : (
          <div className="space-y-1">
            <p className="font-bold text-slate-800">Peta batas administrasi</p>
            <p>Data sumber: Badan Informasi Geospasial (BIG), BATAS_DESAKEL_AR, Edisi Juni 2026.</p>
            <p>Skor risiko kecamatan/desa belum tersedia. Batas dan warna tidak menunjukkan tingkat risiko.</p>
            {selectedRiskData && <p>Indeks yang tersedia hanya untuk {selectedRiskData.name}.</p>}
            <a
              className="font-semibold text-blue-800 underline"
              href="https://data.go.id/dataset/dataset/batas_desakel_ar"
              target="_blank"
              rel="noreferrer"
            >
              Metadata dataset BIG
            </a>
          </div>
        )}
        {mapAdminLevel === 'kabkota' && <div className="mt-2 pt-1.5 border-t border-slate-100" role="status" aria-live="polite">
          <p className="font-bold text-amber-900">{selectedStatusLabel}</p>
          <p className="text-[10px] text-slate-700">{dataModeLabel}</p>
          {updatedAtLabel && (
            <p className="text-[10px] text-slate-600">Diperbarui {updatedAtLabel} WIB</p>
          )}
          {isUsingCachedData && cacheSavedAtLabel && (
            <p className="text-[10px] text-slate-600">Disimpan di perangkat {cacheSavedAtLabel} WIB</p>
          )}
          {riskCacheWarning && (
            <p className="text-[10px] text-amber-900" role="status">{riskCacheWarning}</p>
          )}
          {isUsingCachedData && (
            <button
              type="button"
              onClick={retryRiskRequest}
              disabled={riskApiLoading}
              className="mt-1 min-h-11 rounded-md bg-slate-900 px-2 text-[10px] font-semibold text-white disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
            >
              {riskApiLoading ? 'Memeriksa koneksi…' : 'Coba ambil data terbaru'}
            </button>
          )}
          {forecastState === 'error' && (
            <div className="mt-1.5" role="alert">
              <p className="text-[10px] text-red-800">{riskApiError}</p>
              <button
                type="button"
                onClick={retryRiskRequest}
                className="mt-1 min-h-11 px-2 rounded-md bg-slate-900 text-white text-[10px] font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
              >
                Coba lagi
              </button>
            </div>
          )}
          {forecastState === 'empty' && (
            <p className="text-[10px] text-slate-600 mt-1">
              Tidak ada skor API untuk tanggal ini; nilai peta adalah simulasi.
            </p>
          )}
        </div>}
      </div>

      {!selectedFeature && (
        <div className="absolute top-[15.5rem] left-3 right-3 sm:top-20 sm:left-auto sm:right-4 z-[1000] sm:w-64 max-h-[34vh] overflow-y-auto bg-white/95 backdrop-blur p-3 rounded-xl shadow-lg border border-slate-200 text-xs">
          <p className="font-bold text-slate-800 mb-2">
            5 Wilayah Risiko Tertinggi · {activeDayTab.label}
          </p>
          {forecastState !== 'live' && forecastState !== 'fallback' && !isWaitingForRisk && (
            <p className="text-[10px] text-amber-800 mb-2">
              Peringkat di bawah memakai nilai simulasi, bukan prakiraan.
            </p>
          )}
          {isWaitingForRisk ? (
            <p className="text-slate-500" role="status">Memuat daftar wilayah...</p>
          ) : (
            <ol className="space-y-1" aria-label="Lima wilayah dengan skor tertinggi">
              {topRisks.map((item) => {
                const score = getScoreByFilter(item.risk)
                return (
                  <li key={item.code}>
                    <button
                      type="button"
                      onClick={() => selectRegion(item.code)}
                      aria-label={`${item.name}, ${getRiskMeta(score).level}, skor ${score} dari 100`}
                      className="w-full min-h-11 flex items-center justify-between gap-2 text-left hover:text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500"
                    >
                      <span className="truncate">{item.name}</span>
                      <span className="font-bold shrink-0 text-right">
                        {getRiskMeta(score).level} · {score}/100
                      </span>
                    </button>
                  </li>
                )
              })}
            </ol>
          )}
          {!isWaitingForRisk && regionOptions.length > 0 && (
            <details className="mt-2 border-t border-slate-200 pt-2">
              <summary className="min-h-11 flex items-center cursor-pointer font-semibold text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500">
                Pilih dari semua 33 wilayah
              </summary>
              <ul className="max-h-48 overflow-y-auto divide-y divide-slate-100" aria-label="Daftar 33 kabupaten dan kota">
                {regionOptions.map((region) => {
                  const score = getScoreByFilter(getRegionForecastRisk(
                    riskForecasts,
                    region.feature,
                    activeForecastDate,
                    hazardType,
                    selectedDay,
                  ))
                  return (
                    <li key={region.code}>
                      <button
                        type="button"
                        onClick={() => selectRegion(region.code)}
                        aria-label={`Pilih ${region.name}, ${getRiskMeta(score).level}, skor ${score} dari 100`}
                        className="w-full min-h-11 flex items-center justify-between gap-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500"
                      >
                        <span>{region.name}</span>
                        <span className="font-semibold shrink-0">{getRiskMeta(score).level} · {score}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </details>
          )}
        </div>
      )}

      {selectedRegionCode && mapAdminLevel !== 'kabkota' && (
        <div
          className="absolute bottom-24 left-3 right-14 sm:bottom-auto sm:left-auto sm:right-4 sm:top-4 sm:w-[min(20rem,calc(100vw-1.5rem))] z-[1200] rounded-xl border border-slate-200 bg-white/95 p-3 text-xs shadow-lg backdrop-blur"
          aria-label="Navigasi tingkat wilayah"
        >
          <p className="font-bold text-slate-900">
            {mapAdminLevel === 'kabkota'
              ? selectedRegion?.name || formatGeoName(selectedFeature?.properties)
              : mapAdminLevel === 'kecamatan'
                ? `${selectedRegion?.name || 'Wilayah'} · Kecamatan`
                : `${selectedRegion?.name || 'Wilayah'} · ${selectedKecamatanFeature?.properties?.NAME_3 || 'Desa/kelurahan'}`}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {mapAdminLevel === 'kabkota' ? (
              <button
                type="button"
                onClick={openAdminMap}
                className="min-h-11 rounded-lg bg-slate-900 px-3 font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
              >
                Lihat kecamatan dan desa
              </button>
            ) : (
              <button
                type="button"
                onClick={returnToParentMap}
                className="min-h-11 rounded-lg bg-slate-900 px-3 font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
              >
                {mapAdminLevel === 'desa' ? 'Kembali ke kecamatan' : 'Kembali ke kabupaten/kota'}
              </button>
            )}
            <button
              type="button"
              onClick={() => selectRegion(null)}
              className="min-h-11 rounded-lg border border-slate-300 px-3 font-semibold text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
            >
              Peta Sumatera Utara
            </button>
          </div>
          <p className="mt-2 text-slate-700">
            Batas: BIG, BATAS_DESAKEL_AR Edisi Juni 2026.
            {localRiskData
              ? ' Warna menunjukkan estimasi risiko lokal snapshot.'
              : ' Skor risiko lokal belum tersedia.'}
            {' '}
            <a
              className="font-semibold underline"
              href="https://data.go.id/dataset/dataset/batas_desakel_ar"
              target="_blank"
              rel="noreferrer"
            >
              Sumber BIG
            </a>
          </p>
          {adminGeoLoading && mapAdminLevel !== 'kabkota' && (
            <p className="mt-2 text-slate-600" role="status">Memuat subset batas wilayah…</p>
          )}
          {localRiskLoading && (
            <p className="mt-2 text-slate-600" role="status">Memuat skor lokal…</p>
          )}
          {adminGeoError && mapAdminLevel !== 'kabkota' && (
            <div className="mt-2 text-red-800" role="alert">
              <p>{adminGeoError}</p>
              <button
                type="button"
                onClick={retryAdminGeoJson}
                className="mt-1 min-h-11 rounded-md border border-red-300 px-3 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
              >
                Coba lagi
              </button>
            </div>
          )}
          {localRiskError && (
            <div className="mt-2 text-red-800" role="alert">
              <p>{localRiskError}</p>
              <button
                type="button"
                onClick={retryLocalRisk}
                className="mt-1 min-h-11 rounded-md border border-red-300 px-3 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
              >
                Coba lagi skor lokal
              </button>
            </div>
          )}
          {localRiskData && (
            <div className="mt-3 border-t border-slate-200 pt-3">
              <label htmlFor="local-admin-search" className="block font-semibold text-slate-800">
                Cari kecamatan/desa
              </label>
              <input
                id="local-admin-search"
                type="search"
                value={adminSearchTerm}
                onChange={(event) => setAdminSearchTerm(event.target.value)}
                placeholder="Nama kecamatan atau desa..."
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500"
              />
              {adminSearchResults.length > 0 && (
                <ul className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-slate-200">
                  {adminSearchResults.map((feature) => (
                    <li key={feature.code}>
                      <button
                        type="button"
                        onClick={() => selectAdminSearchResult(feature)}
                        className="min-h-11 w-full border-b border-slate-100 px-3 text-left hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500"
                      >
                        <span className="block font-semibold text-slate-900">{feature.name}</span>
                        <span className="block text-[10px] text-slate-600">
                          {feature.level === 'kecamatan' ? 'Kecamatan' : feature.unitType}
                          {feature.parentKecamatanName ? ` · ${feature.parentKecamatanName}` : ''}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {/* Panel Detail Wilayah */}
      {mapAdminLevel === 'kabkota' && <RegionDetailPanel
        regionData={selectedRiskData}
        dayLabel={selectedDayLabel}
        hazardType={hazardType}
        trendData={riskTrend}
        isFavorite={Boolean(selectedRiskData && favoriteState.codes.includes(selectedRiskData.code))}
        favoriteRegions={favoriteRegions}
        onToggleFavorite={() => {
          if (selectedRiskData) toggleFavorite(selectedRiskData.code)
        }}
        isUsingCachedData={isUsingCachedData}
        cacheSavedAtLabel={cacheSavedAtLabel}
        isRefreshingRisk={riskApiLoading}
        onRetryRisk={retryRiskRequest}
        onViewAdministrativeDetail={openAdminMap}
        onClose={() => selectRegion(null)}
      />}

      {mapAdminLevel !== 'kabkota' && selectedLocalFeature && selectedLocalForecast && (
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
      )}

      {/* Peta Leaflet */}
      <MapContainer
        center={sumutCenter}
        zoom={7}
        className="h-full w-full z-10"
        zoomControl={false}
        zoomAnimation={false}
        minZoom={6}
        maxZoom={12}
        maxBounds={sumutBounds}
        maxBoundsViscosity={0.85}
      >
        <ZoomControl position="bottomright" />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> | Boundaries: <a href="https://www.geoboundaries.org/">geoBoundaries</a> (BPS, WFP, OCHA ROAP), CC BY 3.0 IGO | <a href="https://data.go.id/dataset/dataset/batas_desakel_ar">BIG, BATAS_DESAKEL_AR, Edisi Juni 2026</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {displayedGeoData && (
          <GeoJSON
            key={`${mapAdminLevel}-${selectedDay}-${hazardType}-${riskForecasts.length}-${selectedRegionCode || 'none'}-${selectedKecamatanCode || 'none'}`}
            data={displayedGeoData}
            style={styleFeature}
            onEachFeature={onEachFeature}
          />
        )}
        <MapViewportController
          geoData={displayedGeoData}
          targetFeature={mapTargetFeature}
          targetMaxZoom={mapAdminLevel === 'desa' ? 12 : 11}
        />
      </MapContainer>
    </div>
  )
}