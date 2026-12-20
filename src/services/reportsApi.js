const DEFAULT_API_BASE_URL = 'http://127.0.0.1:8000'

async function request(path, { method = 'GET', body, token, fetchImpl = globalThis.fetch } = {}) {
  const apiBaseUrl = import.meta.env?.VITE_API_BASE_URL || DEFAULT_API_BASE_URL
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData
  let response
  try {
    response = await fetchImpl(new URL(path, apiBaseUrl), {
      method,
      headers: {
        Accept: 'application/json',
        ...(body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { 'X-Admin-Token': token } : {}),
      },
      ...(body ? { body: isFormData ? body : JSON.stringify(body) } : {}),
    })
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error('Layanan laporan tidak dapat dijangkau.', { cause: error })
    }
    throw error
  }
  if (!response.ok) {
    let detail = `SiagaSumut API returned HTTP ${response.status}.`
    try {
      const payload = await response.json()
      if (typeof payload.detail === 'string') detail = payload.detail
    } catch {
      // Keep the HTTP status when the response has no JSON detail.
    }
    throw new Error(detail)
  }
  return response.status === 204 ? null : response.json()
}

export function createCitizenReport(payload, fetchImpl) {
  return request('/reports', { method: 'POST', body: payload, fetchImpl })
}

export function getVerifiedCitizenReports(fetchImpl) {
  return request('/reports', { fetchImpl })
}

export function getAdminCitizenReports(token, fetchImpl) {
  return request('/admin/reports', { token, fetchImpl })
}

export function getAdminReportPhoto(id, token, fetchImpl) {
  return request(`/admin/reports/${encodeURIComponent(id)}/photo`, { token, fetchImpl })
}

export function moderateCitizenReport(id, token, payload, fetchImpl) {
  return request(`/admin/reports/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    token,
    body: payload,
    fetchImpl,
  })
}

export function deleteCitizenReport(id, token, fetchImpl) {
  return request(`/admin/reports/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
    fetchImpl,
  })
}
