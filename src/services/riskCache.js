
export const RISK_SNAPSHOT_STORAGE_KEY = 'siagasumut.last-risk-snapshot.v1'

function isStorageError(error) {
  return typeof DOMException !== 'undefined' && error instanceof DOMException
}

function isValidTimestamp(value) {
  return typeof value === 'string' && !Number.isNaN(new Date(value).getTime())
}

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }

  const parsedDate = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsedDate.getTime())
    && parsedDate.toISOString().slice(0, 10) === value
}

function isRiskRecord(record) {
  return record
    && typeof record.regionCode === 'string'
    && /^\d{4}$/.test(record.regionCode)
    && isValidDate(record.forecastDate)
    && ['flood', 'landslide'].includes(record.hazardType)
    && Number.isFinite(record.score)
    && record.score >= 0
    && record.score <= 100
    && Array.isArray(record.mainFactors)
    && Array.isArray(record.actions)
    && (record.generatedAt == null || isValidTimestamp(record.generatedAt))
}

export function readRiskSnapshot(storage) {
  if (!storage) {
    return {
      snapshot: null,
      error: 'Penyimpanan lokal tidak tersedia; risiko offline tidak dapat dipulihkan.',
    }
  }

  let rawValue

  try {
    rawValue = storage.getItem(RISK_SNAPSHOT_STORAGE_KEY)
  } catch (error) {
    if (!isStorageError(error)) throw error

    return {
      snapshot: null,
      error: 'Data risiko offline tidak dapat dibaca dari perangkat.',
    }
  }

  if (rawValue == null) return { snapshot: null, error: null }

  let snapshot

  try {
    snapshot = JSON.parse(rawValue)
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error

    return {
      snapshot: null,
      error: 'Data risiko offline tersimpan dengan format tidak valid.',
    }
  }

  if (
    snapshot?.schemaVersion !== 1
    || !isValidTimestamp(snapshot.savedAt)
    || !Array.isArray(snapshot.records)
    || !snapshot.records.every(isRiskRecord)
  ) {
    return {
      snapshot: null,
      error: 'Data risiko offline tersimpan dengan format tidak valid.',
    }
  }

  return { snapshot, error: null }
}

export function saveRiskSnapshot(storage, records, savedAt = new Date().toISOString()) {
  if (!Array.isArray(records) || !records.every(isRiskRecord)) {
    return {
      savedAt: null,
      error: 'Respons risiko tidak valid; cache tidak diperbarui.',
    }
  }

  if (!storage) {
    return {
      savedAt: null,
      error: 'Penyimpanan lokal tidak tersedia; cache risiko tidak diperbarui.',
    }
  }

  const snapshot = { schemaVersion: 1, savedAt, records }

  try {
    storage.setItem(RISK_SNAPSHOT_STORAGE_KEY, JSON.stringify(snapshot))
    return { savedAt, error: null }
  } catch (error) {
    if (!isStorageError(error)) throw error

    return {
      savedAt: null,
      error: 'Data risiko tidak dapat disimpan untuk mode offline.',
    }
  }
}

export function markRiskRecordsAsCached(records) {
  return records.map((record) => ({
    ...record,
    dataStatus: record.dataStatus === 'live' ? 'fallback' : record.dataStatus,
  }))
}

export function getSnapshotDates(records) {
  return [...new Set(
    records
      .map((record) => record.forecastDate)
      .filter(isValidDate),
  )].sort((a, b) => a.localeCompare(b))
}
