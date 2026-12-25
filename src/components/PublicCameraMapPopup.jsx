import { useState } from 'react'
import { REGIONS_BY_CODE } from '../data/regions'

function CameraDetails({ camera, onBack }) {
  const region = REGIONS_BY_CODE.get(camera.regionCode)

  return (
    <div className="flex max-h-[18rem] min-w-[13rem] max-w-[17rem] flex-col text-xs text-slate-800 max-sm:max-h-[14rem]">
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="min-h-9 font-semibold text-blue-800 underline"
          >
            Kembali ke daftar kamera
          </button>
        )}
        <h3 className="text-sm font-bold text-slate-900">{camera.name}</h3>
        <p>Lokasi: {camera.locationDescription}</p>
        <p>Wilayah: {region?.name || camera.regionCode}</p>
        <p>Status terakhir: {camera.status} · verifikasi {camera.lastVerifiedAt}</p>
        <p>Sumber: {camera.owner}</p>
        {camera.coordinateNote && <p>{camera.coordinateNote}</p>}
        <p>{camera.verificationNote}</p>
        <p className="font-semibold text-amber-800">
          Kamera kondisi jalan dari sumber publik; bukan sensor banjir atau longsor dan bukan milik SiagaSumut.
        </p>
        <p>{camera.attribution}</p>
      </div>
      <a
        href={camera.officialUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-2 inline-flex min-h-11 shrink-0 items-center border-t border-slate-200 pt-2 font-semibold text-blue-800 underline"
      >
        Lihat Siaran Langsung
      </a>
    </div>
  )
}

export function CameraClusterPopup({ group }) {
  const [selectedCameraId, setSelectedCameraId] = useState(null)
  const selectedCamera = group.points.find((camera) => camera.id === selectedCameraId)

  if (selectedCamera) {
    return (
      <CameraDetails
        camera={selectedCamera}
        onBack={() => setSelectedCameraId(null)}
      />
    )
  }

  if (group.points.length === 1) {
    return <CameraDetails camera={group.points[0]} />
  }

  return (
    <div className="max-h-[18rem] min-w-[13rem] max-w-[17rem] space-y-2 overflow-y-auto text-xs max-sm:max-h-[14rem]">
      <h3 className="font-bold text-slate-900">{group.points.length} titik kamera berdekatan</h3>
      <ul className="space-y-1">
        {group.points.map((camera) => (
          <li key={camera.id}>
            <button
              type="button"
              onClick={() => setSelectedCameraId(camera.id)}
              className="min-h-11 w-full rounded border border-slate-200 px-2 py-1 text-left font-semibold text-slate-800 hover:bg-slate-50"
            >
              {camera.name}
              <span className="block font-normal text-slate-600">{camera.status}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
