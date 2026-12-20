export const PUBLIC_CAMERA_REGISTRY = Object.freeze({
  requiredFields: Object.freeze([
    'name',
    'latitude',
    'longitude',
    'regionCode',
    'owner',
    'accessType',
    'officialUrl',
    'status',
    'attribution',
  ]),
  cameras: Object.freeze([]),
  portals: Object.freeze([
    Object.freeze({
      name: 'CCTV Kota Medan — MedanHub',
      regionCode: '1271',
      owner: 'Pemerintah Kota Medan; ITS dikelola Dinas Perhubungan Kota Medan',
      accessType: 'tautan HTTPS resmi saja; stream individual tidak ditanamkan',
      officialUrl: 'https://medanhub.medan.go.id/cctv',
      status: 'Portal publik terdaftar; kamera individual, koordinat, status feed, dan izin embed belum terverifikasi.',
      attribution: 'Pemerintah Kota Medan / MedanHub; ITS / Dinas Perhubungan Kota Medan.',
      lastVerifiedAt: '2026-12-20',
    }),
  ]),
})
