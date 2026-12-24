import { useState } from 'react'
import { REGIONS_BY_CODE } from '../data/regions'

function CameraDetails({ camera, onBack }) {
  const region = REGIONS_BY_CODE.get(camera.regionCode)

  return (
    <div className="max-h-[18rem] min-w-[13rem] max-w-[17rem] space-y-2 overflow-y-auto text-xs text-slate-800">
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
      <p>{region?.name || camera.regionCode}</p>
      <p>Status terakhir: {camera.status} · verifikasi {camera.lastVerifiedAt}</p>
      <p>{camera.owner}</p>
      <p className="font-semibold text-amber-800">
        Kamera kondisi jalan dari sumber publik; bukan sensor banjir atau longsor dan bukan milik SiagaSumut.
      </p>
      <p>{camera.attribution}</p>
      <a
        href={camera.officialUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center font-semibold text-blue-800 underline"
      >
        Buka tayangan di sumber asli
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
    <div className="max-h-[18rem] min-w-[13rem] max-w-[17rem] space-y-2 overflow-y-auto text-xs">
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
