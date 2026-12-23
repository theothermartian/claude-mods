import { expect, test } from 'claude-code/testing'

import { FALLBACK, tableInkOf } from '../hooks/palette'
import { rowsPng, tilePixels } from '../hooks/strip'

const CELL = { width: 19, height: 50 }
const ink = tableInkOf(FALLBACK)

test('the top left tile is clear outside its rounded corner and filled inside', async () => {
  const pixels = tilePixels('top', 'left', CELL, ink, '#334455')
  expect(pixels.length).toBe(19 * 50 * 4)
  const at = (x: number, y: number) => [...pixels.slice((y * 19 + x) * 4, (y * 19 + x) * 4 + 4)]
  expect(at(0, 25)[3]).toBe(0)
  expect(at(18, 49)).toEqual([0x33, 0x44, 0x55, 255])
  expect(at(0, 49)).toEqual([0x89, 0xb4, 0xfa, 255])
})

test('a wide piece is a small PNG', async () => {
  const png = rowsPng(tilePixels('top', 'span', CELL, ink, '#334455'), 90 * 19)
  expect(new DataView(png.buffer).getUint32(16)).toBe(90 * 19)
  expect(png.length < 6000).toBe(true)
})

test('a row with no tint leaves the terminal background', async () => {
  const pixels = tilePixels('bottom', 'span', CELL, ink, undefined)
  expect([...pixels.slice(0, 4)]).toEqual([0, 0, 0, 0])
})
