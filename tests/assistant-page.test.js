import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const assistantPage = await readFile(
  new URL('../src/pages/AssistantPage.jsx', import.meta.url),
  'utf8',
)

test('assistant page is free chat without region or hazard dropdown defaults', () => {
  assert.doesNotMatch(assistantPage, /<select\b/)
  assert.doesNotMatch(assistantPage, /selectedRegionCode|selectedHazard/)
  assert.match(assistantPage, /onClick=\{\(\) => setQuestion\(example\)\}/)
})
