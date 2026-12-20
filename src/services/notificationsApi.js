const DEFAULT_API_BASE_URL = 'http://127.0.0.1:8000'

async function request(path, { method = 'GET', token, body, fetchImpl = globalThis.fetch } = {}) {
  const apiBaseUrl = import.meta.env?.VITE_API_BASE_URL || DEFAULT_API_BASE_URL
  let response
  try {
    response = await fetchImpl(new URL(path, apiBaseUrl), {
      method,
      headers: {
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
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

export function createNotificationSubscription(payload, fetchImpl) {
  return request('/notifications/subscriptions', {
    method: 'POST',
    body: payload,
    fetchImpl,
  })
}

export function getNotificationSubscription(id, token, fetchImpl) {
  return request(`/notifications/subscriptions/${encodeURIComponent(id)}`, {
    token,
    fetchImpl,
  })
}

export function updateNotificationSubscription(id, token, payload, fetchImpl) {
  return request(`/notifications/subscriptions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    token,
    body: payload,
    fetchImpl,
  })
}

export function deleteNotificationSubscription(id, token, fetchImpl) {
  return request(`/notifications/subscriptions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
    fetchImpl,
  })
}
