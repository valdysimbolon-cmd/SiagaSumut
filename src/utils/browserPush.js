import { REGIONS } from '../data/regions.js'

const VALID_REGION_CODES = new Set(REGIONS.map((region) => region.code))

export function decodeVapidPublicKey(encodedKey) {
  if (typeof encodedKey !== 'string' || !/^[A-Za-z0-9_-]+={0,2}$/.test(encodedKey)) {
    throw new Error('Kunci notifikasi tidak valid.')
  }

  const base64 = encodedKey.replace(/-/g, '+').replace(/_/g, '/')
  let binary
  try {
    binary = globalThis.atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))
  } catch {
    throw new Error('Kunci notifikasi tidak valid.')
  }
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0))
  if (bytes.length !== 65 || bytes[0] !== 4) {
    throw new Error('Kunci notifikasi tidak valid.')
  }
  return bytes
}

export function normalizeRegionCodes(codes) {
  if (!Array.isArray(codes)) return []
  return [...new Set(codes.filter((code) => VALID_REGION_CODES.has(code)))]
}

// Backend subscription storage can be lost (e.g. in-memory store restart)
// while the browser subscription survives. Re-send the existing subscription
// and its saved regions to the idempotent save endpoint so the server knows
// about it again. No permission request is involved. Failures propagate so
// the UI can report them instead of claiming alerts are active.
export async function resyncPushSubscription({ subscription, regionCodes, save }) {
  const codes = normalizeRegionCodes(regionCodes)
  if (!subscription || codes.length === 0) {
    return { status: 'skipped', regionCodes: codes }
  }
  await save(subscription, codes)
  return { status: 'synced', regionCodes: codes }
}
