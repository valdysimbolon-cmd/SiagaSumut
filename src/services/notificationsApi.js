const DEFAULT_API_BASE_URL = 'http://127.0.0.1:8000'

async function request(path, { method = 'GET', body, fetchImpl = globalThis.fetch } = {}) {
  const apiBaseUrl = import.meta.env?.VITE_API_BASE_URL || DEFAULT_API_BASE_URL
  let response
  try {
    response = await fetchImpl(new URL(path, apiBaseUrl), {
      method,
      headers: {
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(
        'Layanan notifikasi tidak dapat dijangkau. Periksa koneksi backend.',
        { cause: error },
      )
    }
    throw error
  }
  if (!response.ok) {
    let detail = `SiagaSumut API returned HTTP ${response.status}.`
    try {
      const payload = await response.json()
      if (typeof payload.detail === 'string') detail = payload.detail
    } catch {
      // Keep the HTTP status when the server does not return JSON.
    }
    throw new Error(detail)
  }
  if (response.status === 204) return null
  return response.json()
}

export function getVapidPublicKey(fetchImpl) {
  return request('/notifications/vapid-public-key', { fetchImpl })
}

export function savePushSubscription(subscription, regionCodes, fetchImpl) {
  return request('/notifications/push-subscriptions', {
    method: 'POST',
    body: { subscription, regionCodes },
    fetchImpl,
  })
}

export function deletePushSubscription(subscription, fetchImpl) {
  return request('/notifications/push-subscriptions', {
    method: 'DELETE',
    body: { subscription },
    fetchImpl,
  })
}
