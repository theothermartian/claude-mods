import { atom, read } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import { drawTable } from './draw-table'
import { bandOf, FALLBACK, parseTerminal, syntaxOf, tableInkOf, themeJson, themePair } from './palette'
import type { Mode, Terminal } from './palette'
import { needsPicture, piecesOf } from './tables'

// One cell in pixels, as the terminal said it; undefined where it does not, as in tmux.
const cellPixels = atom({ plugin: 'engine', key: 'cellPixels' } as const, undefined)

// Ghostty shows pictures; elsewhere the frame is text.
const cellOf = async ($: EngineInterface) =>
  (await $.env.get('TERM_PROGRAM').catch(() => undefined)) === 'ghostty' ? await read($, cellPixels) : undefined

const APP = '/Applications/Ghostty.app/Contents'
const MODES: readonly Mode[] = ['dark', 'light']

const run = ($: EngineInterface, argv: string[]) => $.process.run(argv, { timeoutMs: 2000 })
const textOf = ($: EngineInterface, path: string) => $.fs.read(path).then(String, () => undefined)

// The colours Ghostty is set to now, for dark and light, and which of the two shows.
async function readGhostty($: EngineInterface): Promise<{ modes: Record<Mode, Terminal>; shown: Mode } | undefined> {
  const bin = await $.env.get('GHOSTTY_BIN_DIR')
  if (!bin && (await $.env.get('TERM_PROGRAM')) !== 'ghostty') return undefined
  const got = await run($, [`${bin || `${APP}/MacOS`}/ghostty`, '+show-config'])
  if (got.exitCode !== 0) return undefined

  const one = parseTerminal(got.stdout)
  const pair = themePair(got.stdout)
  if (!pair) return { modes: { dark: one, light: one }, shown: 'dark' }

  const home = await $.env.get('HOME')
  const resources = (await $.env.get('GHOSTTY_RESOURCES_DIR')) || `${APP}/Resources/ghostty`
  const load = async (name: string) => {
    const file =
      (await textOf($, name.startsWith('/') ? name : `${home}/.config/ghostty/themes/${name}`)) ??
      (await textOf($, `${resources}/themes/${name}`))
    return file === undefined ? one : parseTerminal(file)
  }
  const style = await run($, ['defaults', 'read', '-g', 'AppleInterfaceStyle'])
  return {
    modes: { dark: await load(pair.dark), light: await load(pair.light) },
    shown: style.stdout.trim() === 'Dark' ? 'dark' : 'light',
  }
}

// The theme cc-intelligent-ui draws the rest of a reply with: /iui theme ghostty-cards.
async function writeTheme($: EngineInterface, modes: Record<Mode, Terminal>) {
  const dir = `${await $.env.get('HOME')}/.claude/cc-intelligent-ui/themes/ghostty-cards`
  const files: [string, string][] = [['theme.json', themeJson(modes)]]
  for (const mode of MODES) {
    const source = String(await $.fs.read(`${$.plugin.root}/theme/${mode}.tmTheme`))
    files.unshift([`${mode}.tmTheme`, syntaxOf(source, modes[mode])])
  }
  await run($, ['mkdir', '-p', dir])
  for (const [name, text] of files) {
    if ((await textOf($, `${dir}/${name}`)) !== text) await $.fs.write(`${dir}/${name}`, text)
  }
}

// What the person wrote, here or from a phone. Notices and other agents keep their own rows.
const MINE: ReadonlySet<string> = new Set(['composer', 'bridge'])
const MAX_CHARS = 20_000
// The columns left of a reply, where its bullet sits.
const GUTTER = 2
const IMAGE = /\[Image #\d+\]/g

let look = bandOf(FALLBACK)
let tableInk = tableInkOf(FALLBACK)
let seen = ''

// Reads the Ghostty theme again; on a change, every band and table draws in the new colours.
const refresh = async ($: EngineInterface) => {
  try {
    const got = await readGhostty($)
    const key = JSON.stringify(got)
    if (!got || key === seen) return
    seen = key
    look = bandOf(got.modes[got.shown])
    tableInk = tableInkOf(got.modes[got.shown])
    $.ui.invalidate('ui.render')
    await writeTheme($, got.modes)
  } catch (error) {
    $.ui.log(`Ghostty colours not read: ${error instanceof Error ? error.message : String(error)}`, { to: 'debug' })
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await refresh($)
    return next(e)
  })
  on('prompt.submit', async ($, e, next) => {
    await refresh($)
    return next(e)
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    const { text, origin, from, task } = e.props
    if (e.surface !== 'terminal' || !MINE.has(origin.kind) || from || task) return next(e)
    if (!text.trim() || text.length > MAX_CHARS) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    // The rows beneath draw the pasted images; they get only the image marks.
    const marks = text.match(IMAGE)
    const images = marks ? await next({ ...e, props: { ...e.props, text: marks.join(' ') } }) : ''

    return (
      <Box flexDirection="column" marginY={1} width="100%">
        <Box flexDirection="row" width="100%" backgroundColor={look.band}>
          <Box width={1} flexShrink={0} backgroundColor={look.bar}>
            <Text> </Text>
          </Box>
          <Box flexDirection="column" flexGrow={1} flexShrink={1} paddingX={1} paddingY={1}>
            <Text color={look.ink} bold wrap="wrap">
              {text}
            </Text>
          </Box>
        </Box>
        {images}
      </Box>
    )
  })

  // Tables in a reply, with the text around them.
  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    const { text, isFirstOfReply, isSummary } = e.props
    if (e.surface !== 'terminal' || isSummary || !text.includes('|')) return next(e)
    const pieces = piecesOf(text)
    if (!pieces.some(piece => piece.kind === 'table')) return next(e)
    // A reply can go to the mods beneath once, so one piece of it can be a picture.
    const pictures = pieces.filter(piece => piece.kind === 'text' && needsPicture(piece.text))
    if (pictures.length > 1) return next(e)

    const ui = $.ui.resolve(e)
    const { Box, Markdown, Text } = ui
    const room = (e.viewport?.columns ?? 80) - GUTTER - 2
    const cell = await cellOf($)
    const drawn = []
    for (const [i, piece] of pieces.entries()) {
      const isFirst = isFirstOfReply && i === 0
      if (piece === pictures[0]) {
        drawn.push(await next({ ...e, props: { ...e.props, text: piece.text, isFirstOfReply: isFirst } }))
        continue
      }
      const table = piece.kind === 'table' ? drawTable(ui, piece.table, tableInk, room, cell) : undefined
      drawn.push(
        <Box flexDirection="row" marginTop={1}>
          <Box width={GUTTER} flexShrink={0}>
            <Text>{isFirst ? '⏺' : ' '}</Text>
          </Box>
          {table ?? (
            <Box flexDirection="column" width={room}>
              <Markdown text={piece.kind === 'table' ? piece.source : piece.text} />
            </Box>
          )}
        </Box>,
      )
    }
    return <Box flexDirection="column">{drawn}</Box>
  }).catch(($, e, next) => next(e))
}
