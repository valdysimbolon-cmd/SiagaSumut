import { useState } from 'react'
import { Check, Copy, Star } from 'lucide-react'
import {
  getBrowserStorage,
  getPreparednessItems,
  getPreparednessStorageKey,
  readPreparednessChecks,
  savePreparednessChecks,
} from '../utils/userPreferences'

export default function RegionUserTools({
  regionCode,
  hazard,
  level,
  shareUrl,
  whatsappUrl,
  isFavorite,
  onToggleFavorite,
  isSimulation,
}) {
  const checklistItems = getPreparednessItems(hazard, level)
  const storageKey = getPreparednessStorageKey(regionCode, hazard)
  const [savedChecks, setSavedChecks] = useState(
    () => readPreparednessChecks(getBrowserStorage(), storageKey),
  )
  const [copyMessage, setCopyMessage] = useState('')
  const [preferenceError, setPreferenceError] = useState(savedChecks.error)
  const completedCount = checklistItems.filter((item) => savedChecks.checks[item.id]).length

  const toggleChecklistItem = (itemId) => {
    const checks = { ...savedChecks.checks, [itemId]: !savedChecks.checks[itemId] }
    const error = savePreparednessChecks(getBrowserStorage(), storageKey, checks)
    setSavedChecks({ checks, error })
    setPreferenceError(error)
  }

  const copyShareUrl = async () => {
    if (!navigator.clipboard?.writeText) {
      setCopyMessage('Salin tautan tidak didukung browser ini.')
      return
    }

    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopyMessage('Tautan risiko berhasil disalin.')
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'akses clipboard ditolak'
      setCopyMessage(`Tautan tidak dapat disalin: ${reason}`)
    }
  }

  return (
    <section aria-labelledby="region-user-tools-title" className="space-y-3 rounded-3xl border border-[#DCE5DE] bg-white p-4">
      <div>
        <h3 id="region-user-tools-title" className="text-sm font-bold text-[#063B2A]">
          Wilayah Saya
        </h3>
        <button
          type="button"
          onClick={onToggleFavorite}
          aria-pressed={isFavorite}
          className="mt-1 inline-flex min-h-11 items-center gap-2 rounded-full text-sm font-semibold text-[#0A4D33] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A4D33]"
        >
          <Star className={`h-4 w-4 ${isFavorite ? 'fill-amber-400 text-amber-700' : ''}`} />
          {isFavorite ? 'Hapus dari wilayah favorit' : 'Simpan sebagai wilayah favorit'}
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={copyShareUrl}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#DCE5DE] px-4 text-xs font-semibold text-[#1F4F3D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A4D33]"
        >
          <Copy className="h-4 w-4" />
          Salin tautan risiko
        </button>
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center rounded-full bg-[#063B2A] px-4 text-xs font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A4D33]"
        >
          Bagikan via WhatsApp
        </a>
      </div>
      {copyMessage && <p role="status" className="text-xs text-[#1F4F3D]">{copyMessage}</p>}

      <div className="border-t border-[#DCE5DE] pt-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h4 className="text-xs font-bold text-[#063B2A]">Checklist kesiapsiagaan</h4>
            <p className="mt-1 text-[11px] text-[#4A5D54]">
              {hazard === 'flood' ? 'Banjir' : 'Tanah longsor'} · level {level}
              {isSimulation ? ' · skor simulasi' : ''}
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-[#EFFAF2] px-2 py-1 text-xs font-semibold text-[#1F4F3D]">
            {completedCount} dari {checklistItems.length}
          </span>
        </div>
        <ul className="mt-2 space-y-1">
          {checklistItems.map((item) => {
            const checked = Boolean(savedChecks.checks[item.id])
            return (
              <li key={item.id}>
                <label className="flex min-h-11 cursor-pointer items-start gap-2 py-2 text-xs text-[#1F4F3D]">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleChecklistItem(item.id)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#0A4D33]"
                  />
                  <span>{item.label}</span>
                  {checked && <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-[#0A4D33]" />}
                </label>
              </li>
            )
          })}
        </ul>
        <p className="mt-1 text-[11px] text-[#4A5D54]">
          Checklist ini hanya mencatat persiapan yang Anda centang di perangkat ini; bukan penilaian admin
          dan tidak menggantikan arahan resmi.
        </p>
      </div>

      {preferenceError && <p role="alert" className="text-xs text-amber-900">{preferenceError}</p>}
    </section>
  )
}
