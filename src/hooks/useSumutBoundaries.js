import { useEffect, useState } from 'react'

export default function useSumutBoundaries() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    fetch('/data/sumut-kabkota.geojson', { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json()
      })
      .then((boundaries) => {
        if (boundaries?.type !== 'FeatureCollection' || !Array.isArray(boundaries.features)) {
          throw new Error('Invalid boundary data')
        }
        setData(boundaries)
      })
      .catch((loadError) => {
        if (loadError.name !== 'AbortError') {
          setError('Batas wilayah Sumatera Utara gagal dimuat.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [])

  return { data, loading, error }
}
