import { expect, test } from 'claude-code/testing'

import { cellsOf, columnsOf, needsPicture, piecesOf, runsOf, widthOf, wrapRuns } from '../hooks/tables'

const REPLY = 'Before.\n\n| A | B |\n|---|--:|\n| **x** | 1 |\n| `a\\|b` | 22 |\n\nAfter.'

test('a reply is cut at its table', async () => {
  const pieces = piecesOf(REPLY)
  expect(pieces.map(p => p.kind)).toEqual(['text', 'table', 'text'])
  const one = pieces[1]!
  if (one.kind !== 'table') throw new Error('no table')
  expect(one.table.align).toEqual(['left', 'right'])
  expect(one.table.rows[1]![0]).toEqual([{ text: 'a|b', style: 'code' }])
})

test('a table in a code block, a list or a quote is left alone', async () => {
  for (const text of ['```\n| A | B |\n|---|---|\n| 1 | 2 |\n```', '> | A | B |\n> |---|---|', 'a | b\nplain']) {
    expect(piecesOf(text)).toEqual([{ kind: 'text', text }])
  }
})

test('inline marks become runs', async () => {
  expect(runsOf('see **bold `x`** and [doc](https://a.b) snake_case_name')).toEqual([
    { text: 'see ', style: 'plain' }, { text: 'bold ', style: 'bold' }, { text: 'x', style: 'code' },
    { text: ' and ', style: 'plain' }, { text: 'doc', style: 'link', href: 'https://a.b' }, { text: ' snake_case_name', style: 'plain' },
  ])
  expect(cellsOf('| a |  | c |')).toEqual(['a', '', 'c'])
})

test('only math, images and typst need a picture', async () => {
  for (const text of ['$x^2$', '$$a$$', '![a](b.png)', '```typst\n#a\n```']) expect(needsPicture(text)).toBe(true)
  for (const text of ['costs $5 or $10', 'set $HOME and $PATH', '```bash\nls\n```']) expect(needsPicture(text)).toBe(false)
})

test('long cells wrap inside the room', async () => {
  const lines = wrapRuns(runsOf('one two `three`, abcdefghijklmno'), 8)
  expect(lines.map(line => line.map(run => run.text).join(''))).toEqual(['one two', 'three,', 'abcdefgh', 'ijklmno'])
  expect(widthOf('日本 ✅')).toBe(7)
  const [piece] = piecesOf(`| A | B |\n|---|---|\n| short | ${'word '.repeat(60)}|`)
  if (piece?.kind !== 'table') throw new Error('no table')
  const widths = columnsOf(piece.table, 60)!
  expect(widths).toEqual([5, 48])
  expect(columnsOf(piece.table, 12)).toBe(undefined)
})

test('text around a table is Markdown; a piece with math goes beneath', async ($, on) => {
  const seen: string[] = []
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    seen.push((e.props as { text: string }).text)
    return <Text>engine</Text>
  })
  const ui = await $.ui.mount({
    plugin: 'prompt-spotlight', component: 'AssistantMessage', requestId: 'r', surface: 'terminal',
    viewport: { columns: 80, rows: 40 }, props: { text: `${REPLY}\n\n$$x^2$$`, isFirstOfReply: true },
  } as never)
  expect(seen).toEqual(['After.\n\n$$x^2$$'])
  expect(await ui.find({ type: 'Markdown' })).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /▁/ }))?.text).toBe('▁'.repeat(12))
  await ui.unmount()
})
