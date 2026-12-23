import type { Elements } from 'claude-code'

import type { TableInk } from './palette'
import { tileOf } from './strip'
import type { Cell, Edge, Part } from './strip'
import { columnsOf, widthOf, wrapRuns } from './tables'
import type { Align, Run, Table } from './tables'

type Ui = Pick<Elements['terminal'], 'Box' | 'Image' | 'Link' | 'Text'>

const pads = (align: Align, free: number): [number, number] =>
  align === 'right' ? [free, 0] : align === 'center' ? [Math.floor(free / 2), Math.ceil(free / 2)] : [0, free]

/**
 * The table as rows of cells; undefined when `room` is too narrow for it. With `cell` (a
 * terminal that shows pictures) the frame has rounded corners and the header has padding.
 */
export function drawTable({ Box, Image, Link, Text }: Ui, table: Table, ink: TableInk, room: number, cell?: Cell) {
  const widths = columnsOf(table, room)
  if (!widths) return undefined

  // The sides are text. Box-drawing lines run through the middle of a cell, so a fill never meets them. These
  // blocks sit on the cell's edge: the frame touches the fills on all four sides.
  const total = widths.reduce((sum, width) => sum + width + 3, 1)
  const edge = (kind: Edge, fill?: string) => {
    if (cell) {
      const tile = (part: Part, columns = 1) => (
        <Image source={tileOf(kind, part, columns, cell, ink, fill)} columns={columns} rows={1} alt=" " />
      )
      return (
        <Box flexDirection="row">
          {tile('left')}
          {widths.flatMap((width, col) => [col > 0 ? tile('cross') : '', tile('span', width + 2)])}
          {tile('right')}
        </Box>
      )
    }
    return kind === 'middle' ? '' : <Text color={ink.frame}>{(kind === 'top' ? '▁' : '▔').repeat(total)}</Text>
  }
  const last = table.rows.length === 0 ? ink.head : table.rows.length % 2 === 0 ? ink.stripe : undefined
  const runOf = (run: Run, base: string, isHead: boolean) =>
    run.style === 'link' ? (
      <Text color={ink.link} underline bold={isHead}>
        <Link href={run.href!}>{run.text}</Link>
      </Text>
    ) : (
      <Text
        color={run.style === 'code' ? ink.code : base}
        bold={isHead || run.style === 'bold'}
        italic={run.style === 'italic'}
        strikethrough={run.style === 'strike'}
      >
        {run.text}
      </Text>
    )
  const row = (cells: readonly Run[][], kind: 'head' | 'odd' | 'even') => {
    const wrapped = cells.map((cell, col) => wrapRuns(cell, widths[col]!))
    const height = Math.max(...wrapped.map(lines => lines.length))
    const fill = kind === 'head' ? ink.head : kind === 'even' ? ink.stripe : undefined
    return Array.from({ length: height }, (_, at) => (
      <Box flexDirection="row" {...(fill ? { backgroundColor: fill } : {})}>
        <Text color={ink.frame}>▏</Text>
        {wrapped.map((lines, col) => {
          const line = lines[at] ?? []
          const used = line.reduce((sum, run) => sum + widthOf(run.text), 0)
          const [before, after] = pads(table.align[col]!, Math.max(0, widths[col]! - used))
          const base = kind === 'head' ? ink.headText : col === 0 ? ink.first : ink.text
          return (
            <Box flexDirection="row" flexShrink={0}>
              {col > 0 ? <Text color={ink.line}>│</Text> : ''}
              <Text>{' '.repeat(before + 1)}</Text>
              {line.filter(run => run.text).map(run => runOf(run, base, kind === 'head'))}
              <Text>{' '.repeat(after + 1)}</Text>
            </Box>
          )
        })}
        <Text color={ink.frame}>▕</Text>
      </Box>
    ))
  }

  return (
    <Box flexDirection="column" flexShrink={0}>
      {edge('top', ink.head)}
      {row(table.header, 'head')}
      {table.rows.length > 0 ? edge('middle', ink.head) : ''}
      {table.rows.flatMap((cells, i) => row(cells, i % 2 === 1 ? 'even' : 'odd'))}
      {edge('bottom', last)}
    </Box>
  )
}
