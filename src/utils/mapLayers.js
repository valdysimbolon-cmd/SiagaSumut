export const MAP_LAYERS = Object.freeze([
  Object.freeze({ id: 'risk', label: 'Indeks Bahaya' }),
  Object.freeze({ id: 'reports', label: 'Laporan Warga' }),
  Object.freeze({ id: 'cameras', label: 'Kamera' }),
  Object.freeze({ id: 'evacuation', label: 'Evakuasi' }),
])

export const INITIAL_MAP_LAYERS = Object.freeze({
  risk: true,
  reports: false,
  cameras: false,
  evacuation: false,
})

export function toggleMapLayerVisibility(layers, layerId) {
  if (!Object.hasOwn(INITIAL_MAP_LAYERS, layerId)) return layers
  return { ...layers, [layerId]: !layers[layerId] }
}

export function getMapLegendVisibility(layers, mapAdminLevel) {
  return {
    risk: mapAdminLevel === 'kabkota' && layers.risk,
    reports: layers.reports,
    cameras: layers.cameras,
    evacuation: layers.evacuation,
    administrative: mapAdminLevel !== 'kabkota',
  }
}
