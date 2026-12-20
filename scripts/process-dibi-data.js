import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { REGIONS } from '../src/data/regions.js';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(scriptDirectory, '..');
const rawDirectory = resolve(projectRoot, 'backend/data/raw');
const outputPath = resolve(projectRoot, 'backend/data/processed/dibi-region-history-2015-2025.json');
const eventsOutputPath = resolve(projectRoot, 'backend/data/processed/dibi-events-2015-2025.json');

const EXPORTS = [
  { fileName: 'dibi_banjir_sumut_2015_2025.csv', key: 'flood', label: 'Banjir' },
  { fileName: 'dibi_tanah_longsor_sumut_2015_2025.csv', key: 'landslide', label: 'Longsor' },
];

const DIBI_EXPORT_METADATA = {
  downloadDate: '2026-12-19',
  downloadDateEvidence: 'Local file creation timestamps; the CSV exports do not contain an export timestamp.',
  filters: {
    province: 'Sumatera Utara',
    disasterTypes: ['Banjir', 'Tanah Longsor'],
    yearRange: [2015, 2025],
  },
  license: {
    name: 'Open Data Commons Attribution License (ODC-By) v1.0',
    url: 'https://opendatacommons.org/licenses/by/1-0/',
    attribution: 'Badan Nasional Penanggulangan Bencana (BNPB), Data dan Informasi Bencana Indonesia (DIBI).',
  },
}

const REQUIRED_COLUMNS = [
  'id',
  'Tanggal / Waktu Kejadian',
  'Tahun',
  'Bulan',
  'Kode Provinsi',
  'Provinsi',
  'Kode Kabupaten',
  'Kabupaten',
  'Jenis Bencana',
  'is_bencana',
  'Jumlah Kejadian',
];

const IMPACT_COLUMNS = {
  fatalities: 'Meninggal',
  missing: 'Hilang',
  injuredOrIll: 'Luka / Sakit',
  affectedOrDisplaced: 'menderita_mengungsi',
  homesHeavilyDamaged: 'Rumah Rusak Berat',
  homesModeratelyDamaged: 'Rumah Rusak Sedang',
  homesSlightlyDamaged: 'Rumah Rusak Ringan',
  homesFlooded: 'Rumah Terendam',
  educationFacilitiesDamaged: 'Satuan Pendidikan Rusak',
  worshipFacilitiesDamaged: 'Rumah Ibadat Rusak',
  healthFacilitiesDamaged: 'Fasilitas Pelayanan Kesehatan Rusak',
  officesDamaged: 'Kantor Rusak',
  bridgesDamaged: 'Jembatan Rusak',
};

const NAME_ALIASES = new Map([
  ['toba', 'tobasamosir'],
  ['padangsidempuan', 'padangsidimpuan'],
]);

function normalizeName(value) {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/^(kabupaten|kab|kota)\s*\.?\s*/u, '')
    .replace(/[^a-z0-9]/gu, '');
}

function canonicalName(value) {
  const normalized = normalizeName(value);
  return NAME_ALIASES.get(normalized) ?? normalized;
}

export function parseCsv(contents, sourceLabel = 'CSV') {
  const text = contents.replace(/^\uFEFF/u, '');
  const records = [];
  let record = [];
  let field = '';
  let insideQuotes = false;
  let afterQuote = false;

  const finishRecord = () => {
    record.push(field);
    if (record.some((value) => value !== '')) {
      records.push(record);
    }
    record = [];
    field = '';
    afterQuote = false;
  };

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];

    if (insideQuotes) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          insideQuotes = false;
          afterQuote = true;
        }
      } else {
        field += character;
      }
      continue;
    }

    if (afterQuote) {
      if (character === ',') {
        record.push(field);
        field = '';
        afterQuote = false;
      } else if (character === '\r' || character === '\n') {
        finishRecord();
        if (character === '\r' && text[index + 1] === '\n') {
          index += 1;
        }
      } else if (character !== ' ' && character !== '\t') {
        throw new Error(`${sourceLabel}: unexpected character after a quoted field at offset ${index}`);
      }
      continue;
    }

    if (character === '"') {
      if (field !== '') {
        throw new Error(`${sourceLabel}: quote inside an unquoted field at offset ${index}`);
      }
      insideQuotes = true;
    } else if (character === ',') {
      record.push(field);
      field = '';
    } else if (character === '\r' || character === '\n') {
      finishRecord();
      if (character === '\r' && text[index + 1] === '\n') {
        index += 1;
      }
    } else {
      field += character;
    }
  }

  if (insideQuotes) {
    throw new Error(`${sourceLabel}: unterminated quoted field`);
  }
  if (field !== '' || record.length > 0 || afterQuote) {
    finishRecord();
  }

  if (records.length < 2) {
    throw new Error(`${sourceLabel}: expected a header and at least one data row`);
  }

  const [headers, ...rows] = records;
  if (new Set(headers).size !== headers.length || headers.some((header) => header === '')) {
    throw new Error(`${sourceLabel}: headers must be non-empty and unique`);
  }

  return rows.map((values, rowIndex) => {
    if (values.length !== headers.length) {
      throw new Error(`${sourceLabel}: row ${rowIndex + 2} has ${values.length} fields; expected ${headers.length}`);
    }
    return Object.fromEntries(headers.map((header, index) => [header, values[index]]));
  });
}

function readNumericField(row, column, rowLabel) {
  const value = row[column]?.trim();
  if (!value || !/^\d+(?:\.\d+)?$/u.test(value)) {
    throw new Error(`${rowLabel}: "${column}" must be a non-negative number`);
  }
  const number = Number(value);
  if (!Number.isFinite(number)) {
    throw new Error(`${rowLabel}: "${column}" is not finite`);
  }
  return number;
}

function readEventDate(row, rowLabel) {
  const sourceDateTime = row['Tanggal / Waktu Kejadian']?.trim() ?? '';
  const date = /^(\d{4})-(\d{2})-(\d{2})(?:[ T])/u.exec(sourceDateTime);
  if (!date) {
    throw new Error(`${rowLabel}: invalid "Tanggal / Waktu Kejadian"`);
  }

  const [, year, month, day] = date;
  const parsed = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (
    parsed.getUTCFullYear() !== Number(year)
    || parsed.getUTCMonth() !== Number(month) - 1
    || parsed.getUTCDate() !== Number(day)
  ) {
    throw new Error(`${rowLabel}: invalid calendar date`);
  }
  if (row.Tahun !== year || Number(row.Bulan) !== Number(month)) {
    throw new Error(`${rowLabel}: date does not match the exported year/month columns`);
  }
  return { year, month, date: `${year}-${month}-${day}`, sourceDateTime };
}

function buildRegionIndex(regions) {
  const byName = new Map();
  const codes = new Set();
  for (const region of regions) {
    if (!region.code || codes.has(region.code)) {
      throw new Error(`Region profiles contain a missing or duplicate BPS code: ${region.code ?? '(empty)'}`);
    }
    codes.add(region.code);
    const name = canonicalName(region.boundaryName ?? region.name);
    if (!name || byName.has(name)) {
      throw new Error(`Region profiles contain a missing or ambiguous boundary name: ${region.boundaryName ?? region.name}`);
    }
    byName.set(name, region);
  }
  return byName;
}

function emptyTypeSummary() {
  return {
    recordCount: 0,
    reportedEventCount: 0,
    annual: {},
    impacts: Object.fromEntries(Object.keys(IMPACT_COLUMNS).map((key) => [key, 0])),
  };
}

function addToSummary(summary, year, reportedCount, impacts) {
  summary.recordCount += 1;
  summary.reportedEventCount += reportedCount;
  if (!summary.annual[year]) {
    summary.annual[year] = { recordCount: 0, reportedEventCount: 0 };
  }
  summary.annual[year].recordCount += 1;
  summary.annual[year].reportedEventCount += reportedCount;
  for (const [key, value] of Object.entries(impacts)) {
    summary.impacts[key] += value;
  }
}

export function aggregateDibiExports({ floodRows, landslideRows, regions, sourceFiles = [] }) {
  if (regions.length !== 33) {
    throw new Error(`Expected 33 region profiles; received ${regions.length}`);
  }

  const regionIndex = buildRegionIndex(regions);
  const summaries = regions.map((region) => ({
    code: region.code,
    name: region.name,
    flood: emptyTypeSummary(),
    landslide: emptyTypeSummary(),
  }));
  const summaryByCode = new Map(summaries.map((summary) => [summary.code, summary]));
  const seenIds = new Set();
  const sourceCodeToName = new Map();
  const sourceNameToCode = new Map();
  const observedDates = [];
  const events = [];
  const qualityByType = {
    flood: { fractionalReportedCountRows: 0, sourceCodeCount: 0 },
    landslide: { fractionalReportedCountRows: 0, sourceCodeCount: 0 },
  };

  const exports = [
    { key: 'flood', label: 'Banjir', rows: floodRows },
    { key: 'landslide', label: 'Longsor', rows: landslideRows },
  ];

  for (const dataExport of exports) {
    const requiredColumns = [...REQUIRED_COLUMNS, ...Object.values(IMPACT_COLUMNS)];
    for (const [rowIndex, row] of dataExport.rows.entries()) {
      const rowLabel = `${dataExport.label} row ${rowIndex + 2}`;
      const missingColumns = requiredColumns.filter((column) => !(column in row));
      if (missingColumns.length > 0) {
        throw new Error(`${rowLabel}: missing required columns: ${missingColumns.join(', ')}`);
      }

      const id = row.id.trim();
      if (!id || seenIds.has(id)) {
        throw new Error(`${rowLabel}: missing or duplicate DIBI record id "${id}"`);
      }
      seenIds.add(id);

      if (row['Kode Provinsi'].trim() !== '12' || canonicalName(row.Provinsi) !== canonicalName('Sumatera Utara')) {
        throw new Error(`${rowLabel}: record is outside the Sumatera Utara export`);
      }
      if (row.is_bencana.trim().toLowerCase() !== 'true') {
        throw new Error(`${rowLabel}: record is not marked as a disaster`);
      }
      if (row['Jenis Bencana'].trim().toLowerCase() !== dataExport.label.toLowerCase()) {
        throw new Error(`${rowLabel}: unexpected disaster type "${row['Jenis Bencana']}"`);
      }

      const sourceCode = row['Kode Kabupaten'].trim();
      if (!/^\d{2}\.\d{2}$/u.test(sourceCode)) {
        throw new Error(`${rowLabel}: invalid DIBI district code "${sourceCode}"`);
      }
      const sourceName = row.Kabupaten.trim();
      const existingName = sourceCodeToName.get(sourceCode);
      const existingCode = sourceNameToCode.get(canonicalName(sourceName));
      if ((existingName && existingName !== sourceName) || (existingCode && existingCode !== sourceCode)) {
        throw new Error(`${rowLabel}: DIBI district code/name cross-reference is inconsistent`);
      }
      sourceCodeToName.set(sourceCode, sourceName);
      sourceNameToCode.set(canonicalName(sourceName), sourceCode);

      const region = regionIndex.get(canonicalName(sourceName));
      if (!region) {
        throw new Error(`${rowLabel}: cannot map DIBI district "${sourceName}" to a BPS region`);
      }

      const { year, date, sourceDateTime } = readEventDate(row, rowLabel);
      observedDates.push(date);
      const reportedCount = readNumericField(row, 'Jumlah Kejadian', rowLabel);
      if (reportedCount === 0) {
        throw new Error(`${rowLabel}: "Jumlah Kejadian" must be greater than zero`);
      }
      if (!Number.isInteger(reportedCount)) {
        qualityByType[dataExport.key].fractionalReportedCountRows += 1;
      }
      const impacts = Object.fromEntries(
        Object.entries(IMPACT_COLUMNS).map(([key, column]) => [
          key,
          readNumericField(row, column, rowLabel),
        ]),
      );

      addToSummary(summaryByCode.get(region.code)[dataExport.key], year, reportedCount, impacts);
      events.push({
        id,
        regionCode: region.code,
        regionName: region.name,
        date,
        sourceDateTime,
        year: Number(year),
        hazardType: dataExport.key,
        reportedEventCount: reportedCount,
      });
    }
    qualityByType[dataExport.key].sourceCodeCount = new Set(
      dataExport.rows.map((row) => row['Kode Kabupaten'].trim()),
    ).size;
  }

  for (const summary of summaries) {
    for (const type of ['flood', 'landslide']) {
      summary[type].annual = Object.fromEntries(
        Object.entries(summary[type].annual).sort(([yearA], [yearB]) => yearA.localeCompare(yearB)),
      );
    }
  }

  return {
    schemaVersion: 1,
    source: 'BNPB Data Informasi Bencana Indonesia (DIBI), user-provided filtered exports',
    sourceUrl: 'https://dibi.bnpb.go.id/',
    downloadDate: DIBI_EXPORT_METADATA.downloadDate,
    downloadDateEvidence: DIBI_EXPORT_METADATA.downloadDateEvidence,
    filters: DIBI_EXPORT_METADATA.filters,
    license: DIBI_EXPORT_METADATA.license,
    period: {
      requested: '2015-2025',
      observedFrom: observedDates.toSorted()[0],
      observedThrough: observedDates.toSorted().at(-1),
    },
    mapping: {
      sourceDistrictNameField: 'Kabupaten',
      sourceDistrictCodeField: 'Kode Kabupaten',
      targetKey: 'BPS code in src/data/regions.js',
      method: 'Normalized district-name crosswalk with explicit aliases; DIBI district codes are not treated as BPS codes.',
    },
    sourceFiles,
    quality: {
      uniqueRecordIds: seenIds.size,
      sourceCodeCount: sourceCodeToName.size,
      fractionalReportedCountRows: qualityByType,
      notes: [
        'Each record is retained by its unique DIBI id; identical date/district records are not automatically deduplicated.',
        'recordCount counts exported rows; reportedEventCount sums the DIBI "Jumlah Kejadian" field, including fractional values.',
        'A zero count means no matching row in these exports, not proof that no disaster occurred.',
        'The exports alone do not establish completeness, reporting bias, or suitability as daily ML labels.',
      ],
    },
    regions: summaries,
    events: events.sort((left, right) =>
      left.date.localeCompare(right.date)
      || left.regionCode.localeCompare(right.regionCode)
      || left.hazardType.localeCompare(right.hazardType)
      || left.id.localeCompare(right.id)),
  };
}

async function loadExport(fileName) {
  const filePath = resolve(rawDirectory, fileName);
  const contents = await readFile(filePath, 'utf8');
  const rows = parseCsv(contents, fileName);
  const sha256 = createHash('sha256').update(contents).digest('hex');
  return { fileName, rows, sha256 };
}

async function main() {
  const loaded = await Promise.all(EXPORTS.map(({ fileName }) => loadExport(fileName)));
  const sourceFiles = loaded.map(({ fileName, rows, sha256 }, index) => ({
    fileName,
    disasterType: EXPORTS[index].label,
    recordCount: rows.length,
    sha256,
  }));
  const result = aggregateDibiExports({
    floodRows: loaded[0].rows,
    landslideRows: loaded[1].rows,
    regions: REGIONS,
    sourceFiles,
  });
  const { events, ...summary } = result;
  const eventHistory = {
    schemaVersion: 1,
    source: 'BNPB Data Informasi Bencana Indonesia (DIBI), user-provided filtered exports',
    sourceUrl: 'https://dibi.bnpb.go.id/',
    license: DIBI_EXPORT_METADATA.license,
    period: summary.period,
    sourceFiles,
    recordCount: events.length,
    limitations: [
      'Tanggal dan teks waktu dipertahankan dari kolom "Tanggal / Waktu Kejadian"; zona waktu pada sumber tidak dinyatakan.',
      'Setiap baris adalah record ekspor DIBI, bukan deduplikasi kejadian lintas record.',
      'Jumlah kejadian mengikuti kolom DIBI dan dapat berupa pecahan; agregat ini tidak membuktikan kelengkapan pelaporan.',
      'Tidak adanya record pada suatu tanggal atau wilayah bukan bukti bahwa bencana tidak terjadi.',
    ],
    events,
  };

  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
  await writeFile(eventsOutputPath, `${JSON.stringify(eventHistory, null, 2)}\n`, 'utf8');
  console.log(`Processed ${loaded[0].rows.length} flood records and ${loaded[1].rows.length} landslide records.`);
  console.log(`Mapped ${summary.regions.length} BPS regions; wrote ${outputPath}.`);
  console.log(`Wrote ${events.length} dated DIBI records to ${eventsOutputPath}.`);
  console.log('DIBI district names were crosswalked to BPS profiles; DIBI codes were not treated as BPS codes.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(`DIBI processing failed: ${error.message}`);
    process.exitCode = 1;
  });
}
