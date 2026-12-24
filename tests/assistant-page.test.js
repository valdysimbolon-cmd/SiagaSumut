import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { getAssistantScoreFacts } from '../src/utils/assistantScoreFacts.js'

const assistantPage = await readFile(
  new URL('../src/pages/AssistantPage.jsx', import.meta.url),
  'utf8',
)

test('assistant page is free chat without region or hazard dropdown defaults', () => {
  assert.doesNotMatch(assistantPage, /<select\b/)
  assert.doesNotMatch(assistantPage, /selectedRegionCode|selectedHazard/)
  assert.match(assistantPage, /onClick=\{\(\) => setQuestion\(example\)\}/)
})

test('assistant score cards use only finite scores tied to a known region and hazard', () => {
  const facts = getAssistantScoreFacts([
    { regionCode: '1206', regionName: 'Kab. Toba', hazardType: 'flood', score: 12.34 },
    { regionCode: '1206', regionName: 'Kab. Toba', hazardType: 'landslide', score: null },
    { regionCode: '1206', regionName: 'Kab. Toba', hazardType: 'unknown', score: 20 },
    { regionName: 'Tidak valid', hazardType: 'flood', score: Number.NaN },
  ])

  assert.deepEqual(facts, [
    { regionCode: '1206', regionName: 'Kab. Toba', hazardType: 'flood', score: 12.34 },
  ])
})
