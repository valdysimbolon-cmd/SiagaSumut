import { findRegionAtCoordinates } from './regionLocation.js'

export function getReportLocationError(features, regionCode, latitude, longitude) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return 'Titik lokasi belum dipilih atau koordinatnya tidak valid.'
  }

  const selectedRegion = features?.find((feature) => feature.properties?.CC_2 === regionCode)
  if (!selectedRegion) return 'Batas wilayah yang dipilih tidak tersedia; coba muat ulang aplikasi.'

  const actualRegion = findRegionAtCoordinates(features, latitude, longitude)
  if (!actualRegion) {
    return 'Pin berada di luar wilayah Sumatera Utara. Geser pin ke dalam batas provinsi.'
  }

  if (actualRegion.properties?.CC_2 !== regionCode) {
    const actualName = actualRegion.properties?.NAME_2 || 'wilayah lain'
    const selectedName = selectedRegion.properties?.NAME_2 || regionCode
    return `Pin berada di ${actualName}, bukan di ${selectedName}. Pilih wilayah yang sesuai atau pindahkan pin.`
  }

  return ''
}
