import assert from 'node:assert/strict'
import test from 'node:test'

import { parseAssistantMarkdown } from '../src/utils/assistantMarkdown.js'

test('assistant Markdown recognizes headings, ordered steps, and responsive table rows', () => {
  const blocks = parseAssistantMarkdown([
    '## Kondisi wilayah',
    '',
    '1. Periksa informasi resmi.',
    '2. Siapkan tas darurat.',
    '',
    '| Bahaya | Skor |',
    '| --- | ---: |',
    '| Banjir | 9.66 |',
  ].join('\n'))

  assert.deepEqual(blocks, [
    { type: 'heading', level: 2, text: 'Kondisi wilayah' },
    { type: 'list', ordered: true, items: ['Periksa informasi resmi.', 'Siapkan tas darurat.'] },
    { type: 'table', headers: ['Bahaya', 'Skor'], rows: [['Banjir', '9.66']] },
  ])
})

test('assistant Markdown keeps raw HTML as inert text instead of interpreting markup', () => {
  const blocks = parseAssistantMarkdown('<img src=x onerror=alert(1)>')

  assert.deepEqual(blocks, [
    { type: 'paragraph', text: '<img src=x onerror=alert(1)>' },
  ])
})
