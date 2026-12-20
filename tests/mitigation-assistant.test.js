import assert from 'node:assert/strict'
import test from 'node:test'
import { answerMitigationQuestion, getAssistantIntent } from '../src/utils/mitigationAssistant.js'

test('mitigation answers cite the matching hazard and phase section', () => {
  const answer = answerMitigationQuestion('Apa yang dilakukan sebelum banjir?')

  assert.match(answer.text, /Sebelum Bencana/)
  assert.ok(answer.references.some((reference) => reference.href === '/panduan#flood-before'))
  assert.ok(answer.references.some((reference) => reference.href === 'https://bpbd.sumutprov.go.id/'))
})

test('emergency intent takes precedence over a generic hazard question', () => {
  const intent = getAssistantIntent('Saya terjebak banjir, darurat', 'flood')
  const answer = answerMitigationQuestion('Saya terjebak banjir, darurat')

  assert.equal(intent.type, 'emergency')
  assert.match(answer.text, /Jangan menunggu jawaban aplikasi/)
})

test('risk answers require a real API record and identify fallback data', () => {
  const answer = answerMitigationQuestion('Berapa skor risiko hari ini?', {
    regionName: 'Kab. Langkat',
    riskRecord: {
      score: 48,
      level: 'Sedang',
      forecastDate: '2026-12-24',
      dataStatus: 'fallback',
      rainfallMm: 20,
      rainfall3dMm: 55,
      rainfall7dMm: 90,
    },
  })

  assert.match(answer.text, /cache\/fallback/)
  assert.match(answer.text, /bukan probabilitas/)
  assert.equal(answer.references[0].href, '/metode#formula-v1')
})

test('simulation and failed API responses are never presented as current risk', () => {
  const simulated = answerMitigationQuestion('Berapa level risiko?', {
    riskRecord: { score: 90, level: 'Sangat Tinggi', dataStatus: 'simulation' },
  })
  const failed = answerMitigationQuestion('Berapa level risiko?', {
    riskError: 'HTTP 503',
  })

  assert.match(simulated.text, /Skor simulasi tidak saya tampilkan/)
  assert.match(failed.text, /HTTP 503/)
})

test('incomplete risk records do not turn null values into zero scores or rainfall', () => {
  const incomplete = answerMitigationQuestion('Berapa skor risiko hari ini?', {
    riskRecord: {
      score: null,
      level: 'Rendah',
      forecastDate: '2026-12-24',
      dataStatus: 'live',
      rainfallMm: null,
    },
  })
  const noRainfall = answerMitigationQuestion('Berapa skor risiko hari ini?', {
    riskRecord: {
      score: 37,
      level: 'Rendah',
      forecastDate: '2026-12-24',
      dataStatus: 'live',
      rainfallMm: null,
    },
  })
  const invalidDate = answerMitigationQuestion('Berapa skor risiko hari ini?', {
    riskRecord: {
      score: 37,
      level: 'Rendah',
      forecastDate: '2026-02-31',
      dataStatus: 'live',
    },
  })

  assert.match(incomplete.text, /Respons risiko tidak lengkap/)
  assert.match(noRainfall.text, /skor 37\/100/)
  assert.doesNotMatch(noRainfall.text, /hujan 1 hari 0 mm/)
  assert.match(invalidDate.text, /Respons risiko tidak lengkap/)
})

test('unsupported official registries and photo classification are stated explicitly', () => {
  const evacuation = answerMitigationQuestion('Di mana titik evakuasi terdekat?')
  const officialShelter = getAssistantIntent('Di mana lokasi pengungsian resmi?')
  const photo = answerMitigationQuestion('Tolong klasifikasi foto laporan')

  assert.match(evacuation.text, /belum tersedia/)
  assert.equal(officialShelter.type, 'evacuation')
  assert.match(photo.text, /Klasifikasi foto otomatis belum tersedia/)
})
