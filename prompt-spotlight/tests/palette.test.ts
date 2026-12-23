import { expect, test } from 'claude-code/testing'

import { bandOf, contrast, FALLBACK, parseTerminal, syntaxOf, tableInkOf, themeJson, themePair } from '../hooks/palette'

const LIGHT = 'background = #eff1f5\nforeground = #4c4f69\npalette = 1=#d20f39\npalette = 3=#df8e1d\npalette = 4=#1e66f5\npalette = 200=#123456'

test('a light theme gives readable colours', async () => {
  const t = parseTerminal(LIGHT)
  expect(t.bg).toBe('#eff1f5')
  expect(t.ansi.length).toBe(16)
  const band = bandOf(t)
  expect(contrast(band.ink, band.band) >= 4.5).toBe(true)
  const colors = JSON.parse(themeJson({ dark: FALLBACK, light: t })).light
  const ink = tableInkOf(t)
  for (const key of ['first', 'text', 'code', 'link'] as const) expect(contrast(ink[key], ink.stripe) >= 4.5).toBe(true)
  expect(contrast(ink.headText, ink.head) >= 4.5).toBe(true)
  for (const key of ['fg', 'link', 'inline-code-fg']) expect(contrast(colors[key], t.bg) >= 4.5).toBe(true)
})

test('a light and dark pair is read, one theme is not a pair', async () => {
  expect(themePair('theme = light:Catppuccin Latte,dark:Catppuccin Mocha')).toEqual({ light: 'Catppuccin Latte', dark: 'Catppuccin Mocha' })
  expect(themePair('theme = Nord')).toBe(undefined)
})

test('syntax colours become the terminal ones', async () => {
  expect(syntaxOf('<string>#3B8EEA</string>', FALLBACK)).toBe('<string>#aeccfc</string>')
})
