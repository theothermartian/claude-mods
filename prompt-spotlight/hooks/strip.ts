// The rows of a table's frame that hold no text, as pictures: a top with rounded corners, the
// line under the header, and a rounded bottom. Each is one terminal row tall, made of tiles
// that are kept, so a table that still streams costs little to draw again.
import type { TableInk } from './palette'

export type Cell = { width: number; height: number }
export type Edge = 'top' | 'middle' | 'bottom'
/** `left` and `right`: the frame's sides. `cross`: a column line. `span`: between them, one pixel wide. */
export type Part = 'left' | 'cross' | 'span' | 'right'
export type Tile = { png: string } | { rgba: string; width: number; height: number }

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
const clamp = (value: number) => Math.max(0, Math.min(1, value))

/** The pixels of one tile. `fill`: the colour of the table row it touches, if tinted. */
export function tilePixels(edge: Edge, part: Part, cell: Cell, ink: TableInk, fill: string | undefined): Uint8Array {
  const { width: w, height: h } = cell
  const width = part === 'span' ? 1 : w
  const thick = Math.max(1, Math.round(w / 8))
  const thin = Math.max(1, Math.round(w / 10))
  const middle = Math.floor(h / 2)
  const radius = Math.min(middle, Math.round(w * 0.9))
  const [frame, line, inside] = [rgb(ink.frame), rgb(ink.line), fill ? rgb(fill) : undefined]
  const lineAt = Math.floor((w - thin) / 2)
  const pixels = new Uint8Array(width * h * 4)

  for (let row = 0; row < h; row++) {
    for (let x = 0; x < width; x++) {
      // From the frame's own side inwards; far from both sides in the other tiles.
      const side = part === 'left' ? x + 0.5 : part === 'right' ? w - x - 0.5 : w * 2
      const isLine = part === 'cross' && x >= lineAt && x < lineAt + thin
      let color: readonly number[] | undefined
      let alpha = 1
      if (edge === 'middle') {
        const isFrame = side < thick || (row >= middle && row < middle + thick)
        color = isFrame ? frame : isLine ? line : row < middle ? inside : undefined
      } else {
        // The bottom is the top upside down. `depth`: how far inside the rounded outline.
        const y = (edge === 'top' ? row : h - 1 - row) + 0.5 - (h - middle)
        const depth = side < radius && y < radius ? radius - Math.hypot(radius - side, radius - y) : Math.min(side, y)
        const inner = clamp(depth - thick + 0.5)
        const under = isLine ? line : inside
        alpha = under ? clamp(depth + 0.5) : clamp(depth + 0.5) - inner
        color = under ? frame.map((v, i) => Math.round(v + (under[i]! - v) * inner)) : frame
      }
      if (color && alpha > 0) pixels.set([...color, Math.round(alpha * 255)], (row * width + x) * 4)
    }
  }
  return pixels
}

const word = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]
const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
  return n >>> 0
})
const chunk = (name: string, data: readonly number[]) => {
  const body = [...[...name].map(c => c.charCodeAt(0)), ...data]
  const crc = body.reduce((sum, byte) => CRC[(sum ^ byte) & 255]! ^ (sum >>> 8), 0xffffffff)
  return [...word(data.length), ...body, ...word((crc ^ 0xffffffff) >>> 0)]
}
// Deflate's length codes 257 to 285: the shortest length of each, and its extra bits.
const LENGTHS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258]
const extraOf = (index: number) => (index < 8 || index === 28 ? 0 : (index >> 2) - 1)

/**
 * A PNG of `width` pixels where each row has one colour, from one RGBA pixel for each row. A
 * terminal keeps a picture's proportions, so a wide piece needs its true size; written as runs,
 * its cost does not grow with the width.
 */
export function rowsPng(column: Uint8Array, width: number): Uint8Array {
  const height = column.length / 4
  const out = [0x78, 0x01]
  let hold = 0
  let held = 0
  const bits = (value: number, count: number) => {
    hold |= value << held
    for (held += count; held >= 8; held -= 8) {
      out.push(hold & 255)
      hold >>>= 8
    }
  }
  // Fixed Huffman codes, first bit first.
  const code = (value: number, count: number) => {
    for (let i = count - 1; i >= 0; i--) bits((value >> i) & 1, 1)
  }
  const symbol = (s: number) =>
    s < 144 ? code(48 + s, 8) : s < 256 ? code(256 + s, 9) : s < 280 ? code(s - 256, 7) : code(s - 88, 8)
  let a = 1
  let b = 0
  const literal = (byte: number) => {
    symbol(byte)
    a = (a + byte) % 65521
    b = (b + a) % 65521
  }
  bits(3, 3)
  for (let row = 0; row < height; row++) {
    // Filter 1: each pixel as its difference from the one before, so all but the first are 0.
    literal(1)
    for (const byte of column.slice(row * 4, row * 4 + 4)) literal(byte)
    let zeros = (width - 1) * 4
    if (zeros > 0) {
      literal(0)
      zeros--
    }
    while (zeros >= 3) {
      const index = LENGTHS.findLastIndex(length => length <= zeros)
      symbol(257 + index)
      bits(0, extraOf(index))
      code(0, 5)
      zeros -= LENGTHS[index]!
      b = (b + LENGTHS[index]! * a) % 65521
    }
    while (zeros-- > 0) literal(0)
  }
  symbol(256)
  if (held > 0) out.push(hold & 255)
  out.push(b >> 8, b & 255, a >> 8, a & 255)
  return Uint8Array.from([
    137, 80, 78, 71, 13, 10, 26, 10,
    ...chunk('IHDR', [...word(width), ...word(height), 8, 6, 0, 0, 0]),
    ...chunk('IDAT', out),
    ...chunk('IEND', []),
  ])
}

const made = new Map<string, Tile>()
/** One tile, `columns` cells wide, kept for the next draw. */
export function tileOf(edge: Edge, part: Part, columns: number, cell: Cell, ink: TableInk, fill: string | undefined): Tile {
  const key = [edge, part, columns, cell.width, cell.height, ink.frame, ink.line, fill].join()
  let tile = made.get(key)
  if (!tile) {
    const pixels = tilePixels(edge, part, cell, ink, fill)
    tile = part === 'span' ? { png: rowsPng(pixels, columns * cell.width).toBase64() } : { rgba: pixels.toBase64(), width: cell.width, height: cell.height }
    if (made.size > 1000) made.clear()
    made.set(key, tile)
  }
  return tile
}
