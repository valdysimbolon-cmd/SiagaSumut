const DEFAULT_API_BASE_URL = 'http://127.0.0.1:8000'
const REPORT_LIST_TIMEOUT_MS = 15000
const REPORT_SUBMIT_TIMEOUT_MS = 30000

async function request(path, { method = 'GET', body, fetchImpl = globalThis.fetch, timeoutMs = REPORT_LIST_TIMEOUT_MS } = {}) {
  const apiBaseUrl = import.meta.env?.VITE_API_BASE_URL || DEFAULT_API_BASE_URL
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timeoutId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null
  let response
  try {
    response = await fetchImpl(new URL(path, apiBaseUrl), {
      method,
      ...(controller ? { signal: controller.signal } : {}),
      headers: {
        Accept: 'application/json',
        ...(body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: isFormData ? body : JSON.stringify(body) } : {}),
    })
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new Error('Layanan laporan terlalu lama merespons. Periksa koneksi lalu coba lagi.', { cause: error })
    }
    if (error instanceof TypeError) {
      throw new Error('Layanan laporan tidak dapat dijangkau.', { cause: error })
    }
    throw error
  } finally {
    if (timeoutId) clearTimeout(timeoutId)
  }
  if (!response.ok) {
    let detail = 'Laporan belum dapat dikirim. Periksa isian dan coba lagi.'
    try {
      const payload = await response.json()
      if (typeof payload.detail === 'string') {
        detail = response.status >= 500
          ? 'Layanan laporan sedang tidak tersedia. Coba lagi nanti.'
          : payload.detail
      } else if (Array.isArray(payload.detail) && response.status === 422) {
        detail = 'Periksa kembali wilayah, lokasi, jenis kejadian, waktu, dan keterangan laporan.'
      }
    } catch {
      if (response.status === 413) detail = 'Ukuran foto maksimal 5 MiB.'
      if (response.status === 415) detail = 'Foto harus berformat JPEG atau PNG.'
      if (response.status === 429) detail = 'Maaf, batas laporan tercapai. Silakan coba lagi setelah satu jam.'
    }
    throw new Error(detail)
  }
  return response.status === 204 ? null : response.json()
}

export function createCitizenReport(payload, fetchImpl) {
  return request('/reports', { method: 'POST', body: payload, fetchImpl, timeoutMs: REPORT_SUBMIT_TIMEOUT_MS })
}

export function getCitizenReports(fetchImpl) {
  return request('/reports', { fetchImpl })
}
