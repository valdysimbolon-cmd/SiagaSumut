import assert from 'node:assert/strict'
import test from 'node:test'

import { postAssistantChat } from '../src/services/assistantApi.js'

function assistantResponse(overrides = {}) {
  return {
    answer: 'Balige berada di Kabupaten Toba.',
    status: 'answered',
    region: { code: '1206', name: 'Kab. Toba', matchedPlace: 'Balige', placeLevel: 'kecamatan' },
    regions: [],
    candidates: [],
    hazards: ['flood'],
    dataStatus: 'live',
    generatedAt: '2026-12-24T06:35:00Z',
    answerSource: 'gemini',
    riskFacts: [],
    tableData: [],
    regionRanking: [],
    references: [{ label: 'Peta risiko', href: '/#map' }],
    chartData: [{
      label: 'Indeks banjir',
      unit: 'indeks /100',
      dataStatus: 'live',
      points: [{ date: '2026-12-24', score: 9.66, rainfallMm: null }],
    }],
    ...overrides,
  }
}

test('postAssistantChat sends the conversation context and validates structured response data', async () => {
  let requestUrl
  let requestOptions
  const payload = {
    question: 'Bagaimana kondisi Balige?',
    history: [{ role: 'user', content: 'Saya tinggal di Balige.' }],
  }
  const result = await postAssistantChat(
    payload,
    {},
    async (url, options) => {
      requestUrl = url
      requestOptions = options
      return { ok: true, json: async () => assistantResponse() }
    },
  )

  assert.equal(requestUrl.pathname, '/assistant/chat')
  assert.equal(requestOptions.method, 'POST')
  assert.equal(requestOptions.headers['Content-Type'], 'application/json')
  assert.deepEqual(JSON.parse(requestOptions.body), payload)
  assert.equal(result.region.matchedPlace, 'Balige')
  assert.equal(result.chartData[0].points[0].score, 9.66)
})

test('postAssistantChat returns the structured polite rate-limit response', async () => {
  const result = await postAssistantChat(
    { question: 'Tanya' },
    {},
    async () => ({
      ok: false,
      status: 429,
      json: async () => assistantResponse({
        answer: 'Terlalu banyak pertanyaan. Silakan coba lagi sebentar.',
        status: 'rate_limited',
        dataStatus: null,
        generatedAt: null,
        riskFacts: [],
        chartData: [],
      }),
    }),
  )

  assert.equal(result.status, 'rate_limited')
  assert.match(result.answer, /coba lagi/)
})

test('postAssistantChat rejects HTTP errors, unsafe references, and malformed chart data', async () => {
  await assert.rejects(
    postAssistantChat({}, {}, async () => ({ ok: false, status: 503 })),
    /HTTP 503/,
  )
  await assert.rejects(
    postAssistantChat(
      {},
      {},
      async () => ({
        ok: true,
        json: async () => assistantResponse({
          references: [{ label: 'Invalid', href: 'javascript:alert(1)' }],
        }),
      }),
    ),
    /invalid assistant response/,
  )
  await assert.rejects(
    postAssistantChat(
      {},
      {},
      async () => ({
        ok: true,
        json: async () => assistantResponse({
          references: [{ label: 'Invalid path', href: '/\\example' }],
        }),
      }),
    ),
    /invalid assistant response/,
  )
  await assert.rejects(
    postAssistantChat(
      {},
      {},
      async () => ({
        ok: true,
        json: async () => assistantResponse({
          regionRanking: [{
            regionCode: '1206',
            regionName: 'Kab. Toba',
            rainfall3dMm: 20,
            rainfall7dMm: 60,
            floodScore: 120,
            floodLevel: 'Rendah',
            landslideScore: null,
            landslideLevel: null,
          }],
        }),
      }),
    ),
    /invalid assistant response/,
  )
  await assert.rejects(
    postAssistantChat(
      {},
      {},
      async () => ({
        ok: true,
        json: async () => assistantResponse({
          chartData: [{
            label: 'Risiko',
            unit: 'indeks',
            dataStatus: 'live',
            points: [{ date: '2026-02-31', score: 12 }],
          }],
        }),
      }),
    ),
    /invalid assistant response/,
  )
})

test('postAssistantChat passes an abort signal with a long retry-aware timeout', async () => {
  let requestOptions
  await postAssistantChat(
    { question: 'Tanya' },
    {},
    async (url, options) => {
      requestOptions = options
      return { ok: true, json: async () => assistantResponse() }
    },
  )
  assert.ok(requestOptions.signal instanceof AbortSignal)
  assert.equal(requestOptions.signal.aborted, false)
})
