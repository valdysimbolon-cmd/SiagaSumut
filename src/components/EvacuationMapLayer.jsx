import { Marker, Popup } from 'react-leaflet'
import L from 'leaflet'
import { EVACUATION_POINTS } from '../data/evacuationPoints'

// Penanda evakuasi: squircle daun hijau gelap berikon rumah aman, berbeda dari
// pin tetes laporan warga dan kotak biru kamera.
const evacuationIcon = L.divIcon({
  className: 'evacuation-map-marker',
  html: '<span style="display:flex;width:38px;height:38px;align-items:center;justify-content:center;border:3px solid #B7F34A;border-radius:4px 16px 4px 16px;background:#063B2A;box-shadow:0 1px 6px #0f172a"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 3 3 10h2v10h6v-6h2v6h6V10h2L12 3Z" fill="#B7F34A"/></svg></span>',
  iconSize: [38, 38],
  iconAnchor: [19, 19],
})

export default function EvacuationMapLayer({ visible }) {
  if (!visible) return null
  return EVACUATION_POINTS.map((point) => (
    <Marker
      key={point.id}
      position={[point.latitude, point.longitude]}
      icon={evacuationIcon}
      title={`${point.name} — titik pengungsian tercatat resmi`}
    >
      <Popup className="evacuation-map-popup">
        <div style={{ fontFamily: 'sans-serif', maxWidth: 260 }}>
          <strong style={{ color: '#063B2A' }}>{point.name}</strong>
          <p style={{ margin: '6px 0 0', fontSize: 13 }}>
            {point.address}, {point.regionName}
          </p>
          <p style={{ margin: '6px 0 0', fontSize: 13 }}>{point.note}</p>
          <p style={{ margin: '6px 0 0', fontSize: 12, color: '#475569' }}>
            Sumber: {point.sourceName}, tercatat {point.recordedAt}. Diverifikasi{' '}
            {point.verifiedAt}. Status kesiapan saat ini tidak diklaim; ikuti
            arahan BPBD dan perangkat desa setempat.
          </p>
          <a
            href={point.sourceUrl}
            target="_blank"
            rel="noreferrer"
            style={{ display: 'inline-block', marginTop: 8, fontSize: 13, fontWeight: 700, color: '#0A4D33' }}
          >
            Lihat sumber resmi
          </a>
        </div>
      </Popup>
    </Marker>
  ))
}
