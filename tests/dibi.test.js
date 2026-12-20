import assert from 'node:assert/strict';
import test from 'node:test';
import { aggregateDibiExports, parseCsv } from '../scripts/process-dibi-data.js';

const impactColumns = [
  'Meninggal',
  'Hilang',
  'Luka / Sakit',
  'menderita_mengungsi',
  'Rumah Rusak Berat',
  'Rumah Rusak Sedang',
  'Rumah Rusak Ringan',
  'Rumah Terendam',
  'Satuan Pendidikan Rusak',
  'Rumah Ibadat Rusak',
  'Fasilitas Pelayanan Kesehatan Rusak',
  'Kantor Rusak',
  'Jembatan Rusak',
];

const regions = [
  { code: '1201', name: 'Kab. Nias', boundaryName: 'Nias' },
  { code: '1202', name: 'Kab. Mandailing Natal', boundaryName: 'Mandailing Natal' },
  { code: '1204', name: 'Kab. Tapanuli Tengah', boundaryName: 'Tapanuli Tengah' },
  { code: '1206', name: 'Kab. Toba', boundaryName: 'Toba Samosir' },
  { code: '1277', name: 'Kota Padangsidimpuan', boundaryName: 'Kota Padangsidimpuan' },
  ...Array.from({ length: 28 }, (_, index) => ({
    code: `9${String(index).padStart(3, '0')}`,
    name: `Test Region ${index}`,
    boundaryName: `Test Region ${index}`,
  })),
];

function makeRow({ id, code, name, type, count = '1.0', date = '2025-01-02 12:00:00', impacts = {} }) {
  const [year, month] = date.split('-');
  return {
    id,
    'Tanggal / Waktu Kejadian': date,
    Tahun: year,
    Bulan: String(Number(month)),
    'Kode Provinsi': '12',
    Provinsi: 'Sumatera Utara',
    'Kode Kabupaten': code,
    Kabupaten: name,
    'Jenis Bencana': type,
    is_bencana: 'True',
    'Jumlah Kejadian': count,
    ...Object.fromEntries(impactColumns.map((column) => [column, impacts[column] ?? '0'])),
  };
}

test('CSV parser supports BOM, escaped quotes, quoted commas and newlines', () => {
  const rows = parseCsv('\uFEFFid,name,note\r\n1,"Nias, Barat","line 1\nline ""2"""\r\n');
  assert.deepEqual(rows, [{ id: '1', name: 'Nias, Barat', note: 'line 1\nline "2"' }]);
});

test('CSV parser reports malformed rows and unclosed quotes', () => {
  assert.throws(() => parseCsv('id,name\n1'), /has 1 fields; expected 2/u);
  assert.throws(() => parseCsv('id,name\n1,"open'), /unterminated quoted field/u);
});

test('district names map to BPS codes instead of assuming DIBI codes are BPS codes', () => {
  const summary = aggregateDibiExports({
    floodRows: [
      makeRow({ id: 'flood-1', code: '12.01', name: 'Tapanuli Tengah', type: 'Banjir', count: '0.5' }),
      makeRow({
        id: 'flood-2',
        code: '12.04',
        name: 'Nias',
        type: 'Banjir',
        impacts: { Meninggal: '2' },
      }),
    ],
    landslideRows: [
      makeRow({ id: 'landslide-1', code: '12.12', name: 'Toba', type: 'Longsor' }),
      makeRow({ id: 'landslide-2', code: '12.77', name: 'Kota Padang Sidempuan', type: 'Longsor' }),
    ],
    regions,
  });

  const byCode = new Map(summary.regions.map((region) => [region.code, region]));
  assert.equal(byCode.get('1204').flood.recordCount, 1);
  assert.equal(byCode.get('1204').flood.reportedEventCount, 0.5);
  assert.equal(byCode.get('1201').flood.impacts.fatalities, 2);
  assert.equal(byCode.get('1206').landslide.recordCount, 1);
  assert.equal(byCode.get('1277').landslide.recordCount, 1);
  assert.equal(byCode.get('1202').flood.recordCount, 0);
  assert.deepEqual(
    summary.events.map(({ id, regionCode, date, sourceDateTime, year, hazardType, reportedEventCount }) => ({
      id,
      regionCode,
      date,
      sourceDateTime,
      year,
      hazardType,
      reportedEventCount,
    })),
    [
      {
        id: 'flood-2',
        regionCode: '1201',
        date: '2025-01-02',
        sourceDateTime: '2025-01-02 12:00:00',
        year: 2025,
        hazardType: 'flood',
        reportedEventCount: 1,
      },
      {
        id: 'flood-1',
        regionCode: '1204',
        date: '2025-01-02',
        sourceDateTime: '2025-01-02 12:00:00',
        year: 2025,
        hazardType: 'flood',
        reportedEventCount: 0.5,
      },
      {
        id: 'landslide-1',
        regionCode: '1206',
        date: '2025-01-02',
        sourceDateTime: '2025-01-02 12:00:00',
        year: 2025,
        hazardType: 'landslide',
        reportedEventCount: 1,
      },
      {
        id: 'landslide-2',
        regionCode: '1277',
        date: '2025-01-02',
        sourceDateTime: '2025-01-02 12:00:00',
        year: 2025,
        hazardType: 'landslide',
        reportedEventCount: 1,
      },
    ],
  );
});

test('DIBI import rejects duplicate ids and category mismatches', () => {
  const duplicate = makeRow({ id: 'same-id', code: '12.04', name: 'Nias', type: 'Banjir' });
  assert.throws(
    () => aggregateDibiExports({ floodRows: [duplicate, { ...duplicate }], landslideRows: [], regions }),
    /duplicate DIBI record id/u,
  );
  assert.throws(
    () => aggregateDibiExports({
      floodRows: [makeRow({ id: 'wrong-type', code: '12.04', name: 'Nias', type: 'Longsor' })],
      landslideRows: [],
      regions,
    }),
    /unexpected disaster type/u,
  );
});
