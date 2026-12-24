const TABLE_SEPARATOR = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/

function isTableLine(line) {
  return line.trim().startsWith('|') && line.trim().endsWith('|')
}

function parseTableRow(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim())
}

function isListLine(line) {
  return /^\s*(?:[-*•]|\d+[.)])\s+/.test(line)
}

function parseListLine(line) {
  const match = line.match(/^\s*(?:([-*•])|(\d+)[.)])\s+(.*)$/)
  return {
    ordered: Boolean(match?.[2]),
    text: match?.[3] ?? '',
  }
}

export function parseAssistantMarkdown(markdown) {
  const lines = typeof markdown === 'string' ? markdown.split(/\r?\n/) : []
  const blocks = []
  let index = 0

  while (index < lines.length) {
    const line = lines[index]
    if (!line.trim()) {
      index += 1
      continue
    }

    if (isTableLine(line)) {
      const tableLines = []
      while (index < lines.length && isTableLine(lines[index])) {
        tableLines.push(lines[index])
        index += 1
      }
      const hasHeader = tableLines.length > 1 && TABLE_SEPARATOR.test(tableLines[1])
      blocks.push({
        type: 'table',
        headers: parseTableRow(tableLines[0]),
        rows: tableLines
          .slice(hasHeader ? 2 : 1)
          .map(parseTableRow),
      })
      continue
    }

    const heading = line.match(/^\s{0,3}(#{1,3})\s+(.+)$/)
    if (heading) {
      blocks.push({
        type: 'heading',
        level: heading[1].length,
        text: heading[2].trim(),
      })
      index += 1
      continue
    }

    if (isListLine(line)) {
      const firstItem = parseListLine(line)
      const items = [firstItem.text]
      index += 1
      while (index < lines.length && isListLine(lines[index])) {
        const item = parseListLine(lines[index])
        if (item.ordered !== firstItem.ordered) break
        items.push(item.text)
        index += 1
      }
      blocks.push({ type: 'list', ordered: firstItem.ordered, items })
      continue
    }

    const paragraph = [line.trim()]
    index += 1
    while (
      index < lines.length
      && lines[index].trim()
      && !isTableLine(lines[index])
      && !isListLine(lines[index])
      && !/^\s{0,3}#{1,3}\s+/.test(lines[index])
    ) {
      paragraph.push(lines[index].trim())
      index += 1
    }
    blocks.push({ type: 'paragraph', text: paragraph.join(' ') })
  }

  return blocks
}
