export const FAVORITE_REGIONS_STORAGE_KEY = 'siagasumut.favorite-regions.v1'
export const PREPAREDNESS_STORAGE_KEY = 'siagasumut.preparedness.v1'

function isStorageError(error) {
  return typeof DOMException !== 'undefined' && error instanceof DOMException
}

export function getBrowserStorage() {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch (error) {
    if (!isStorageError(error)) throw error
    return null
  }
}

const CHECKLISTS = {
  flood: [
    { id: 'documents-and-supplies', label: 'Siapkan dokumen penting, obat, air minum, senter, dan powerbank.' },
    { id: 'safe-route', label: 'Kenali rute ke tempat lebih tinggi dan lokasi pengungsian resmi.' },
    { id: 'family-contact', label: 'Sepakati cara menghubungi keluarga jika terpisah.' },
    { id: 'official-updates', label: 'Simpan kanal informasi resmi BMKG dan BPBD.' },
  ],
  landslide: [
    { id: 'documents-and-supplies', label: 'Siapkan dokumen penting, obat, air minum, senter, dan powerbank.' },
    { id: 'safe-route', label: 'Kenali rute menjauh dari lereng dan lokasi pengungsian resmi.' },
    { id: 'warning-signs', label: 'Kenali retakan tanah baru, pohon miring, atau suara gemuruh dari lereng.' },
    { id: 'official-updates', label: 'Simpan kanal informasi resmi BMKG dan BPBD.' },
  ],
}

export function parseFavoriteRegions(rawValue, validRegionCodes) {
  if (rawValue == null) return { codes: [], removedCount: 0, error: null }

  let parsed
  try {
    parsed = JSON.parse(rawValue)
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    return { codes: [], removedCount: 0, error: 'Daftar favorit tersimpan tidak dapat dibaca.' }
  }

  if (!Array.isArray(parsed)) {
    return { codes: [], removedCount: 0, error: 'Format daftar favorit tersimpan tidak valid.' }
  }

  const validCodes = new Set(validRegionCodes)
  const codes = [...new Set(parsed.filter((code) => typeof code === 'string' && validCodes.has(code)))]
  return { codes, removedCount: parsed.length - codes.length, error: null }
}

export function readFavoriteRegions(storage, validRegionCodes) {
  if (!storage) {
    return {
      codes: [],
      removedCount: 0,
      error: 'Penyimpanan lokal tidak tersedia; favorit tidak dapat dipulihkan.',
    }
  }

  let rawValue
  try {
    rawValue = storage.getItem(FAVORITE_REGIONS_STORAGE_KEY)
  } catch (error) {
    if (!isStorageError(error)) throw error
    return {
      codes: [],
      removedCount: 0,
      error: 'Penyimpanan lokal tidak tersedia; favorit tidak dapat dipulihkan.',
    }
  }
  return parseFavoriteRegions(rawValue, validRegionCodes)
}

export function saveFavoriteRegions(storage, codes) {
  if (!storage) return 'Penyimpanan lokal tidak tersedia; favorit tidak dapat disimpan.'
  try {
    storage.setItem(FAVORITE_REGIONS_STORAGE_KEY, JSON.stringify(codes))
    return null
  } catch (error) {
    if (!isStorageError(error)) throw error
    return 'Favorit tidak dapat disimpan pada perangkat ini.'
  }
}

export function getPreparednessItems(hazard, level) {
  const items = CHECKLISTS[hazard]
  if (!items) return []

  if (level === 'Tinggi' || level === 'Sangat Tinggi') {
    return [
      ...items,
      {
        id: 'ready-to-evacuate',
        label: 'Pastikan anggota keluarga siap mengikuti arahan evakuasi resmi bila kondisi memburuk.',
      },
    ]
  }
  return items
}

export function getPreparednessStorageKey(regionCode, hazard) {
  return `${regionCode}:${hazard}`
}

export function readPreparednessChecks(storage, storageKey) {
  if (!storage) {
    return { checks: {}, error: 'Penyimpanan lokal tidak tersedia; checklist tidak dapat dipulihkan.' }
  }

  let rawValue
  try {
    rawValue = storage.getItem(PREPAREDNESS_STORAGE_KEY)
  } catch (error) {
    if (!isStorageError(error)) throw error
    return { checks: {}, error: 'Checklist tidak dapat dibaca dari penyimpanan perangkat.' }
  }
  if (rawValue == null) return { checks: {}, error: null }

  let parsed
  try {
    parsed = JSON.parse(rawValue)
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    return { checks: {}, error: 'Format checklist tersimpan tidak valid.' }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { checks: {}, error: 'Format checklist tersimpan tidak valid.' }
  }
  const checks = parsed[storageKey]
  if (!checks || typeof checks !== 'object' || Array.isArray(checks)) {
    return { checks: {}, error: null }
  }
  return {
    checks: Object.fromEntries(
      Object.entries(checks).filter(([, checked]) => typeof checked === 'boolean'),
    ),
    error: null,
  }
}

export function savePreparednessChecks(storage, storageKey, checks) {
  if (!storage) return 'Penyimpanan lokal tidak tersedia; checklist tidak dapat disimpan.'

  let rawValue
  try {
    rawValue = storage.getItem(PREPAREDNESS_STORAGE_KEY)
  } catch (error) {
    if (!isStorageError(error)) throw error
    return 'Checklist tidak dapat dibaca dari penyimpanan perangkat.'
  }

  let parsed = {}
  if (rawValue != null) {
    try {
      parsed = JSON.parse(rawValue)
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error
      return 'Format checklist tersimpan tidak valid; perubahan tidak disimpan.'
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return 'Format checklist tersimpan tidak valid; perubahan tidak disimpan.'
  }

  try {
    storage.setItem(
      PREPAREDNESS_STORAGE_KEY,
      JSON.stringify({ ...parsed, [storageKey]: checks }),
    )
    return null
  } catch (error) {
    if (!isStorageError(error)) throw error
    return 'Checklist tidak dapat disimpan pada perangkat ini.'
  }
}
