const DEFAULT_API_BASE_URL = 'http://127.0.0.1:8000'

export async function getRisks({ date, hazard, signal } = {}, fetchImpl = globalThis.fetch) {
  const apiBaseUrl = import.meta.env?.VITE_API_BASE_URL || DEFAULT_API_BASE_URL
  const url = new URL('/risks', apiBaseUrl)

  if (date) url.searchParams.set('date', date)
  if (hazard) url.searchParams.set('hazard', hazard)

  const response = await fetchImpl(url, {
    headers: { Accept: 'application/json' },
    signal,
  })

  if (!response.ok) {
    throw new Error(`SiagaSumut API returned HTTP ${response.status}.`)
  }

  const risks = await response.json()
  if (!Array.isArray(risks)) {
    throw new Error('SiagaSumut API returned an invalid risk response.')
  }

  return risks
}
