import { useMemo, useState } from 'react'
import { Marker, Popup, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import { clusterMapPoints } from '../utils/mapPointClustering'
import { CameraClusterPopup } from './PublicCameraMapPopup'

function createCameraIcon(count) {
  const content = count > 1
    ? `<span style="display:flex;width:36px;height:36px;align-items:center;justify-content:center;border:3px solid white;border-radius:8px;background:#075985;color:white;font:bold 12px sans-serif;box-shadow:0 1px 5px #0f172a">${count}</span>`
    : '<span style="display:flex;width:36px;height:36px;align-items:center;justify-content:center;border:3px solid white;border-radius:8px;background:#075985;box-shadow:0 1px 5px #0f172a"><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path d="M4 7h3l1.5-2h7L17 7h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Zm8 2.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0 1.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4Z" fill="white"/></svg></span>'

  return L.divIcon({
    className: 'public-camera-map-marker',
    html: content,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
  })
}

export default function PublicCameraMapLayer({
  cameras,
  visible,
  mobileOverlayInset,
  onPopupOpenChange,
}) {
  const map = useMap()
  const [zoom, setZoom] = useState(map.getZoom())
  const isMobile = window.matchMedia('(max-width: 639px)').matches
  const popupTopInset = isMobile ? mobileOverlayInset : 12
  const popupBottomInset = 12

  useMapEvents({
    zoomend() {
      setZoom(map.getZoom())
    },
    popupopen(event) {
      if (event.popup.options.className === 'public-camera-map-popup') {
        onPopupOpenChange?.(true)
      }
    },
    popupclose(event) {
      if (event.popup.options.className === 'public-camera-map-popup') {
        onPopupOpenChange?.(false)
      }
    },
  })

  const groups = useMemo(
    () => clusterMapPoints(cameras, zoom),
    [cameras, zoom],
  )

  if (!visible) return null

  return groups.map((group) => (
    <Marker
      key={group.id}
      position={[group.latitude, group.longitude]}
      icon={createCameraIcon(group.points.length)}
      title={`${group.points.length} kamera kondisi jalan dari sumber publik`}
    >
      <Popup
        className="public-camera-map-popup"
        autoPanPaddingTopLeft={[12, popupTopInset]}
        autoPanPaddingBottomRight={[12, popupBottomInset]}
      >
        <CameraClusterPopup group={group} />
      </Popup>
    </Marker>
  ))
}
