import { INITIAL_MAP_LAYERS } from './mapLayers.js'

// Keadaan awal tampilan peta. Tombol "Reset tampilan peta" harus
// mengembalikan semuanya, bukan hanya pilihan wilayah: tanpa ini,
// klik reset tidak mengubah apa pun bila pengguna hanya menggeser/
// memperbesar peta atau mengganti filter.
export function getInitialMapViewState(today) {
  return {
    selectedRegionCode: null,
    mapAdminLevel: 'kabkota',
    selectedKecamatanCode: null,
    selectedDesaCode: null,
    hazardType: 'all',
    selectedForecastDate: today,
    mapLayers: { ...INITIAL_MAP_LAYERS },
    cameraMapTarget: null,
    adminSearchTerm: '',
    locationMessage: '',
    locationError: false,
  }
}
