// Colours from the Ghostty theme: the message band, tables, and a theme for cc-intelligent-ui.

export type Mode = 'dark' | 'light'
/** What a Ghostty theme gives: its background, its text and the 16 ANSI colours. */
export type Terminal = { bg: string; fg: string; ansi: readonly string[] }
export type Band = { bar: string; band: string; ink: string }

// Catppuccin Mocha, until the terminal's own colours are read.
export const FALLBACK: Terminal = {
  bg: '#1e1e2e',
  fg: '#cdd6f4',
  ansi: [
    '#45475a', '#f38ba8', '#a6e3a1', '#f9e2af', '#89b4fa', '#f5c2e7', '#94e2d5', '#bac2de',
    '#585b70', '#f7aec2', '#c2ecbf', '#fcd682', '#aeccfc', '#f398da', '#b1eae1', '#a6adc8',
  ],
}

const hexOf = (value: string | undefined): string | undefined => {
  const m = /^#?([0-9a-f]{6})$/i.exec((value ?? '').trim())
  return m ? `#${m[1]!.toLowerCase()}` : undefined
}

/** Reads `ghostty +show-config` output or a theme file; what it leaves out comes from `base`. */
export function parseTerminal(text: string, base: Terminal = FALLBACK): Terminal {
  const ansi = [...base.ansi]
  let { bg, fg } = base
  for (const line of text.split('\n')) {
    const m = /^\s*(background|foreground|palette)\s*=\s*(.*?)\s*$/.exec(line)
    if (!m) continue
    if (m[1] === 'palette') {
      const [index, value] = m[2]!.split('=')
      const hex = hexOf(value)
      if (hex && Number(index) < 16) ansi[Number(index)] = hex
    } else if (m[1] === 'background') bg = hexOf(m[2]) ?? bg
    else fg = hexOf(m[2]) ?? fg
  }
  return { bg, fg, ansi }
}

/** `theme = light:A,dark:B`: both names; undefined for one theme. */
export function themePair(config: string): Record<Mode, string> | undefined {
  const value = /^\s*theme\s*=\s*(.*?)\s*$/m.exec(config)?.[1] ?? ''
  const name = (mode: Mode) => new RegExp(`(?:^|,)\\s*${mode}\\s*:\\s*([^,]+)`).exec(value)?.[1]?.trim()
  const dark = name('dark')
  const light = name('light')
  return dark && light ? { dark, light } : undefined
}

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
/** `a` with `share` of `b` in it. */
export const mix = (a: string, b: string, share: number): string => {
  const [x, y] = [rgb(a), rgb(b)]
  return `#${x.map((v, i) => Math.round(v + (y[i]! - v) * share).toString(16).padStart(2, '0')).join('')}`
}
const luminance = (hex: string) => {
  const [r, g, b] = rgb(hex).map(v => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
export const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}
const strongest = (bg: string) => (contrast('#ffffff', bg) > contrast('#000000', bg) ? '#ffffff' : '#000000')
/** `color`, moved towards white or black until it reads at 4.5:1 on `bg`. */
export const readable = (color: string, bg: string): string => {
  for (let share = 0; share < 1; share += 0.1) {
    const one = mix(color, strongest(bg), share)
    if (contrast(one, bg) >= 4.5) return one
  }
  return strongest(bg)
}

const orangeOf = (t: Terminal) => mix(t.ansi[1]!, t.ansi[3]!, 0.5)

export function bandOf(t: Terminal): Band {
  const bar = orangeOf(t)
  const band = mix(t.bg, bar, 0.22)
  return { bar, band, ink: readable(mix(t.fg, strongest(band), 0.6), band) }
}

export type TableInk = Record<'frame' | 'line' | 'head' | 'headText' | 'stripe' | 'first' | 'text' | 'code' | 'link', string>

/** The colours of a table this mod draws. */
export function tableInkOf(t: Terminal): TableInk {
  const blue = readable(t.ansi[4]!, t.bg)
  const head = mix(t.bg, blue, 0.25)
  const stripe = mix(t.bg, blue, 0.16)
  const ink = (color: string) => readable(color, stripe)
  return {
    frame: blue, line: mix(t.bg, blue, 0.5), head, headText: readable(mix(blue, t.fg, 0.35), head), stripe,
    first: ink(t.ansi[3]!), text: ink(t.fg), code: ink(t.ansi[6]!), link: ink(blue),
  }
}

function replyColors(t: Terminal) {
  const ink = (index: number) => readable(t.ansi[index]!, t.bg)
  const [red, green, yellow, blue, purple, cyan] = [ink(1), ink(2), ink(3), ink(4), ink(5), ink(6)]
  const line = mix(t.bg, t.fg, 0.25)
  return {
    fg: readable(t.fg, t.bg), muted: mix(t.bg, t.fg, 0.65), link: blue, accent: purple, bg: t.bg,
    border: line, 'th-border': blue, 'code-border': line, 'quote-border': purple, check: t.bg,
    'inline-code-fg': cyan, 'inline-code-bg': '#00000000', 'quote-bg': '#00000000', 'code-bg': '#00000000',
    'code-fg': readable(t.fg, t.bg), 'code-plain-fg': cyan,
    red, green, blue, yellow, purple, orange: readable(orangeOf(t), t.bg),  }
}

/** theme.json of the cc-intelligent-ui theme `ghostty-cards`. */
export const themeJson = (modes: Record<Mode, Terminal>): string =>
  `${JSON.stringify({
    name: 'Ghostty cards',
    description: 'The colours of the Ghostty theme',
    syntax: { dark: 'dark.tmTheme', light: 'light.tmTheme' },
    dark: replyColors(modes.dark),
    light: replyColors(modes.light),
    heading: { 'rule-levels': 1 },
    list: { markers: ['-'], numbering: '1.a.i.1.' },
    'inline-code': { 'pad-x-px': 0, 'pad-y-px': 0, 'radius-px': 0 },
    quote: { 'bar-px': 3, 'radius-px': 0 },
    table: { style: 'grid', 'pad-y-px': 10 },
  }, null, 2)}\n`

// VS Code's ANSI colours, which the tmTheme files are written in, by ANSI index.
const VSCODE: Readonly<Record<string, number>> = {
  cd3131: 1, '0dbc79': 2, e5e510: 3, '2472c8': 4, bc3fbc: 5, '11a8cd': 6, '666666': 8,
  f14c4c: 9, '23d18b': 10, f5f543: 11, '3b8eea': 12, d670d6: 13, '29b8db': 14,
  '00bc00': 2, '107c10': 2, '949800': 3, '0451a5': 4, bc05bc: 5, '0598bc': 6, '14ce14': 10, b5ba00: 11,
}
/** A tmTheme file with VS Code's ANSI colours swapped for the terminal's. */
export const syntaxOf = (file: string, t: Terminal): string =>
  file.replace(/#([0-9a-f]{6})\b/gi, (all, hex: string) => {
    if (/^(f{6}|0{6})$/i.test(hex)) return readable(t.fg, t.bg)
    const index = VSCODE[hex.toLowerCase()]
    return index === undefined ? all : readable(index === 8 ? mix(t.bg, t.fg, 0.6) : t.ansi[index]!, t.bg)
  })
