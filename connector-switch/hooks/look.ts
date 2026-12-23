// Catppuccin Mocha, the palette the terminal and the file tree pane use.
export const INK = {
  text: '#cdd6f4',
  soft: '#a6adc8',
  muted: '#7f849c',
  panel: '#11111b',
  hover: '#313244',
  line: '#45475a',
  off: '#313244',
  dark: '#1e1e2e',
  blue: '#89b4fa',
  green: '#a6e3a1',
  yellow: '#f9e2af',
  red: '#f38ba8',
  mauve: '#cba6f7',
  peach: '#fab387',
  teal: '#94e2d5',
  sky: '#89dceb',
} as const

export type Service = { icon: string; tint: string; does: string; group: string }

const PLUG = '\u{F06A5}'
export const HEADER_ICON = PLUG

// Icons are Nerd Font (Material Design) glyphs.
const KNOWN: Record<string, Service> = {
  Gmail: { icon: '\u{F02AB}', tint: INK.red, does: 'Email', group: 'Google' },
  'Google Calendar': { icon: '\u{F00ED}', tint: INK.blue, does: 'Events', group: 'Google' },
  'Google Drive': { icon: '\u{F02B6}', tint: INK.yellow, does: 'Files', group: 'Google' },
  'Google Docs': { icon: '\u{F0219}', tint: INK.sky, does: 'Documents', group: 'Google' },
  'Google Sheets': { icon: '\u{F021B}', tint: INK.green, does: 'Spreadsheets', group: 'Google' },
  'Google Slides': { icon: '\u{F0227}', tint: INK.peach, does: 'Presentations', group: 'Google' },
  'Booking.com': { icon: '\u{F02E3}', tint: INK.blue, does: 'Hotels', group: 'Travel' },
  'Kiwi.com Flights': { icon: '\u{F001D}', tint: INK.teal, does: 'Flights', group: 'Travel' },
  Tripadvisor: { icon: '\u{F03D2}', tint: INK.green, does: 'Reviews', group: 'Travel' },
  'Claude Docs': { icon: '\u{F09EE}', tint: INK.mauve, does: 'Shared docs', group: 'Other' },
}
export const GROUPS = ['Google', 'Travel', 'Other']

export const serviceOf = (label: string): Service =>
  KNOWN[label] ?? { icon: PLUG, tint: INK.mauve, does: '', group: 'Other' }

const ORDER = Object.keys(KNOWN)
export const byOrder = (a: string, b: string) => {
  const [i, j] = [ORDER.indexOf(a), ORDER.indexOf(b)]
  return (i < 0 ? ORDER.length : i) - (j < 0 ? ORDER.length : j) || a.localeCompare(b)
}
