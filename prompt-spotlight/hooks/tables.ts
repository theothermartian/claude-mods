// Markdown tables: found in a reply, parsed, and laid out in terminal cells.

export type Align = 'left' | 'center' | 'right'
export type Style = 'plain' | 'bold' | 'italic' | 'code' | 'link' | 'strike'
export type Run = { text: string; style: Style; href?: string }
export type Table = { header: Run[][]; rows: Run[][][]; align: Align[] }
export type Piece = { kind: 'text'; text: string } | { kind: 'table'; table: Table; source: string }

const RULE = /^ {0,3}\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/
const FENCE = /^ {0,3}(`{3,}|~{3,})/

/** The cells of one row; an escaped pipe stays in its cell. */
export function cellsOf(line: string): string[] {
  const body = line.trim().replace(/^\|/, '').replace(/(^|[^\\])\|$/, '$1')
  return body.split(/(?<!\\)\|/).map(cell => cell.trim().replace(/\\\|/g, '|'))
}

const alignOf = (cell: string): Align => (/^:.*:$/.test(cell) ? 'center' : /:$/.test(cell) ? 'right' : 'left')

/** Inline Markdown as styled runs. */
export function runsOf(cell: string): Run[] {
  const runs: Run[] = []
  const inline = /(`+)(.+?)\1|\*\*(.+?)\*\*|__(.+?)__|~~(.+?)~~|\[([^\]]+)\]\(([^)\s]+)\)|(?<![\w*])\*([^*\s](?:[^*]*[^*\s])?)\*(?![\w*])|(?<!\w)_([^_\s](?:[^_]*[^_\s])?)_(?!\w)/g
  const plain = (text: string) => {
    const clean = text.replace(/<br\s*\/?>/gi, '\n').replace(/\\([\\`*_~[\]()#+.!-])/g, '$1')
    if (clean) runs.push({ text: clean, style: 'plain' })
  }
  // A bold or struck part may hold code or a link: its plain runs take the style.
  const nested = (text: string, style: Style) => {
    for (const run of runsOf(text)) runs.push(run.style === 'plain' ? { ...run, style } : run)
  }
  let at = 0
  for (const m of cell.matchAll(inline)) {
    plain(cell.slice(at, m.index))
    at = m.index + m[0].length
    if (m[2] !== undefined) runs.push({ text: m[2].trim() || m[2], style: 'code' })
    else if (m[6] !== undefined) runs.push({ text: m[6].replace(/[`*]/g, ''), style: 'link', href: m[7]! })
    else if (m[5] !== undefined) nested(m[5], 'strike')
    else if (m[3] !== undefined || m[4] !== undefined) nested((m[3] ?? m[4])!, 'bold')
    else nested((m[8] ?? m[9])!, 'italic')
  }
  plain(cell.slice(at))
  return runs
}

/** A reply cut at its top-level tables. Code blocks, lists and quotes stay whole. */
export function piecesOf(markdown: string): Piece[] {
  const lines = markdown.split('\n')
  const pieces: Piece[] = []
  let text: string[] = []
  let fence = ''
  const flush = () => {
    const joined = text.join('\n').replace(/^(\s*\n)+/, '').trimEnd()
    if (joined.trim()) pieces.push({ kind: 'text', text: joined })
    text = []
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    const mark = FENCE.exec(line)?.[1]
    if (fence) {
      if (mark && mark[0] === fence[0] && mark.length >= fence.length && line.trim() === mark) fence = ''
      text.push(line)
      continue
    }
    if (mark) fence = mark
    const rule = lines[i + 1]
    const isHead = !mark && rule !== undefined && line.includes('|') && rule.includes('|') && RULE.test(rule) && /^ {0,3}[^\s>]/.test(line)
    const header = isHead ? cellsOf(line) : []
    if (!isHead || header.length !== cellsOf(rule).length) {
      text.push(line)
      continue
    }
    flush()
    const rows: Run[][][] = []
    let next = i + 2
    for (; next < lines.length && lines[next]!.includes('|') && !FENCE.test(lines[next]!); next++) {
      const cells = cellsOf(lines[next]!)
      rows.push(header.map((_, col) => runsOf(cells[col] ?? '')))
    }
    pieces.push({ kind: 'table', table: { header: header.map(runsOf), rows, align: cellsOf(rule).map(alignOf) }, source: lines.slice(i, next).join('\n') })
    i = next - 1
  }
  flush()
  return pieces
}

/** Whether a text holds what only cc-intelligent-ui draws: a diagram, math or an image. */
export const needsPicture = (text: string): boolean =>
  /^ {0,3}(`{3,}|~{3,})\s*(typst|typ|math)\b/m.test(text) || /\$\$|!\[[^\]]*\]\(/.test(text) || /(?<![\w$\\])\$[^\s$`][^$`\n]*[\\^_{=][^$`\n]*\$(?!\w)/.test(text)

const segmenter = new Intl.Segmenter()
const WIDE = /\p{Emoji_Presentation}|\p{Extended_Pictographic}\u{FE0F}|\p{sc=Han}|\p{sc=Hiragana}|\p{sc=Katakana}|\p{sc=Hangul}|[\u{3000}-\u{303E}\u{FF01}-\u{FF60}\u{FFE0}-\u{FFE6}]/u
const EMPTY = /^[\p{Mn}\p{Cf}]+$/u
const clusters = (text: string) => [...segmenter.segment(text)].map(one => one.segment)
/** How many terminal cells a text takes. */
export const widthOf = (text: string): number =>
  /^[ -~]*$/.test(text) ? text.length : clusters(text).reduce((sum, one) => sum + (EMPTY.test(one) ? 0 : WIDE.test(one) ? 2 : 1), 0)

/** One cell's runs broken into lines of at most `width` cells. */
export function wrapRuns(runs: readonly Run[], width: number): Run[][] {
  const lines: Run[][] = [[]]
  let used = 0
  const put = (text: string, run: Run) => {
    const line = lines[lines.length - 1]!
    const last = line[line.length - 1]
    if (last && last.style === run.style && last.href === run.href) line[line.length - 1] = { ...last, text: last.text + text }
    else line.push({ ...run, text })
    used += widthOf(text)
  }
  const feed = () => {
    const line = lines[lines.length - 1]!
    const last = line[line.length - 1]
    if (last) line[line.length - 1] = { ...last, text: last.text.trimEnd() }
    lines.push([])
    used = 0
  }
  // A word may run across styles (code, then a comma): its parts stay together.
  const words: { parts: { text: string; run: Run }[]; kind: 'word' | 'space' | 'break' }[] = []
  for (const run of runs) {
    for (const text of run.text.split(/(\n|[^\S\n]+)/).filter(Boolean)) {
      const kind = text === '\n' ? 'break' : text.trim() ? 'word' : 'space'
      const last = words[words.length - 1]
      if (kind === 'word' && last?.kind === 'word') last.parts.push({ text, run })
      else words.push({ parts: [{ text, run }], kind })
    }
  }
  for (const { parts, kind } of words) {
    if (kind === 'break') {
      feed()
      continue
    }
    if (kind === 'space') {
      if (used > 0 && used < width) put(' ', parts[0]!.run)
      continue
    }
    const size = parts.reduce((sum, part) => sum + widthOf(part.text), 0)
    if (used > 0 && used + size > width) feed()
    for (const { text, run } of parts) {
      for (const one of used + widthOf(text) <= width ? [text] : clusters(text)) {
        if (used > 0 && used + widthOf(one) > width) feed()
        put(one, run)
      }
    }
  }
  return lines
}

const MIN_COLUMN = 6

/** Text width of each column so that the table fits `room` cells; undefined when it cannot. */
export function columnsOf(table: Table, room: number): number[] | undefined {
  const count = table.header.length
  // Each column has a space on both sides and a line before it; one line ends the row.
  const space = room - count * 3 - 1
  const natural = table.header.map((head, col) =>
    Math.max(1, ...[head, ...table.rows.map(row => row[col]!)].flatMap(cell => cell.map(run => run.text).join('').split('\n').map(widthOf))))
  if (natural.reduce((a, b) => a + b, 0) <= space) return natural
  if (space < count * MIN_COLUMN) return undefined
  // Narrow columns keep their width; the wide ones share what is left.
  const widths = [...natural]
  let open = natural.map((_, col) => col)
  let left = space
  for (;;) {
    const share = Math.floor(left / open.length)
    const small = open.filter(col => natural[col]! <= share)
    if (small.length === 0) {
      open.forEach((col, i) => (widths[col] = share + (i < left - share * open.length ? 1 : 0)))
      return widths
    }
    for (const col of small) left -= natural[col]!
    open = open.filter(col => !small.includes(col))
  }
}
