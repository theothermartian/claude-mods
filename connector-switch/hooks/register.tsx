import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import { byOrder, GROUPS, HEADER_ICON, INK, serviceOf } from './look'

const PANE = 'connectors'
const PREFIX = 'claude.ai '
const ENGINE_SERVERS = { plugin: 'engine', key: 'servers' } as const

// The connectors switched on in this session, by the name /mcp lists.
const on_ = atom({ plugin: 'connector-switch', key: 'on' } as const, [], {
  shape: 'names-1',
})
const busy = atom({ plugin: 'connector-switch', key: 'busy' } as const, [], {
  shape: 'names-1',
})

const problems = atom({ plugin: 'connector-switch', key: 'problems' } as const, [], {
  shape: 'problems-1',
})

// The focus bar and the `1: ` that the engine draws before a row.
const ROW_LEAD = 4

const isConnector = (server: string) => server.startsWith(PREFIX)
const toolPrefix = (server: string) =>
  `mcp__${server.replace(/[^a-zA-Z0-9_-]/g, '_')}__`
const CONNECTOR_TOOLS = toolPrefix(PREFIX).slice(0, -2)

// Only a terminal session is ours: the desktop app and `claude -p` keep theirs.
const isTerminal = async ($: EngineInterface) =>
  (await $.session.surfaces()).includes('terminal')

const openPane = ($: EngineInterface) =>
  $.ui.open({
    id: PANE,
    title: 'Connectors',
    focus: true,
    closeOnEscape: true,
    rows: 22,
    columns: 50,
    // Our own Box paints the panel; a color here adds grey strips around it.
    backgroundColor: 'transparent',
  })

const fail = async ($: EngineInterface, server: string, text: string) => {
  await update($, on_, list => list.filter(name => name !== server))
  await update($, problems, list => [...list, { name: server, text }])
}

const allOff = async ($: EngineInterface) => {
  await update($, on_, () => [])
  $.ui.invalidate('tool.list')
}

const toggle = async ($: EngineInterface, server: string) => {
  if ((await read($, busy)).includes(server)) return
  await update($, problems, list => list.filter(one => one.name !== server))

  if ((await read($, on_)).includes(server)) {
    await update($, on_, list => list.filter(name => name !== server))
    $.ui.invalidate('tool.list')
    return
  }

  await update($, busy, list => [...list, server])
  try {
    // Marked on first, so that the tools are not hidden as they arrive.
    await update($, on_, list => [...list, server])
    const result = await $.mcp.connect(server)
    if (!result.isConnected) {
      await fail($, server, result.reason === 'auth' ? 'Sign in with /mcp' : 'Did not connect')
    }
  } catch {
    await fail($, server, 'Did not connect')
  } finally {
    await update($, busy, list => list.filter(name => name !== server))
    $.ui.invalidate('tool.list')
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'connectors',
      description: 'Switch claude.ai connectors on or off for this session',
    })

    return next(e)
  })

  // Hold each connector back when the engine is about to join it by itself.
  on('mcp.connect', async ($, e, next) => {
    if (next.origin.plugin !== 'engine' || !isConnector(e.server)) return next(e)
    if (!(await isTerminal($))) return next(e)
    if ((await read($, on_)).includes(e.server)) return next(e)

    return {
      value: {
        isConnected: false,
        reason: 'disabled',
        message: 'Off until you switch it on with /connectors.',
      },
    }
  })

  // A connected server cannot be dropped from here, so "off" hides its tools.
  on('tool.list', async ($, e, next) => {
    const listed = await next(e)
    if (!('value' in listed) || !listed.value || !(await isTerminal($))) return listed
    const shown = (await read($, on_)).map(toolPrefix)

    return {
      ...listed,
      value: listed.value.filter(
        tool =>
          !tool.name.startsWith(CONNECTOR_TOOLS) ||
          shown.some(prefix => tool.name.startsWith(prefix)),
      ),
    }
  })

  on('command.run', { command: 'connectors' }, async $ => {
    await openPane($)

    return { text: 'Connectors pane opened.' }
  })

  on('ui.key', { component: 'Prompt', key: 'ctrl+x c' }, async $ => {
    await openPane($)

    return {}
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const servers = (await $.state.get(ENGINE_SERVERS)).value ?? []
    const active = await read($, on_)
    const waiting = await read($, busy)
    const failed = await read($, problems)
    // Below the chat there are few rows: no headings, and two columns if they fit.
    const isCompact = e.props.placement === 'inline'
    const isSplit = isCompact && e.props.bodyColumns >= 88
    const full = Math.max(30, e.props.bodyColumns - 2)
    const width = isSplit ? Math.floor((full - 4) / 2) : Math.min(full, 58)
    const outer = isSplit ? width * 2 + 4 : width

    const labels = servers
      .map(server => server.name)
      .filter(isConnector)
      .map(name => name.slice(PREFIX.length))
      .sort(byOrder)
    const groups = GROUPS.map(title => ({
      title,
      labels: labels.filter(label => serviceOf(label).group === title),
    })).filter(group => group.labels.length > 0)
    const ordered = groups.flatMap(group => group.labels)
    const count = active.filter(name => labels.includes(name.slice(PREFIX.length))).length

    const pill = (name: string) =>
      waiting.includes(name) ? (
        <Text backgroundColor={INK.yellow} color={INK.dark} bold>{' ··· '}</Text>
      ) : active.includes(name) ? (
        <Text backgroundColor={INK.green} color={INK.dark} bold>{' on  '}</Text>
      ) : (
        <Text backgroundColor={INK.off} color={INK.soft}>{' off '}</Text>
      )

    const row = (label: string) => {
      const name = PREFIX + label
      const service = serviceOf(label)
      const isOn = active.includes(name)
      const index = ordered.indexOf(label)
      const hotkey = index < 9 ? String(index + 1) : index === 9 ? '0' : undefined
      const problem = failed.find(one => one.name === name)?.text
      const note = waiting.includes(name) ? 'Connecting' : (problem ?? service.does)

      return (
        <Box key={`row:${name}`} width={width} hover={{ backgroundColor: INK.hover }}>
          <Button
            key={name}
            plain
            label={`${label}, ${isOn ? 'on' : 'off'}`}
            {...(hotkey ? { hotkey } : {})}
            {...(index === 0 ? { autoFocus: true as const } : {})}
            onPress={() => toggle($, name)}
          >
            <Box flexDirection="row" width={width - ROW_LEAD} marginLeft={hotkey ? 0 : 3}>
              <Box width={3} flexShrink={0}>
                <Text color={isOn ? service.tint : INK.muted}>{service.icon}</Text>
              </Box>
              <Box width={18} flexShrink={0}>
                <Text color={isOn ? INK.text : INK.soft} bold={isOn}>{label}</Text>
              </Box>
              <Box flexGrow={1} flexShrink={1} overflow="hidden">
                <Text color={problem ? INK.red : INK.muted} wrap="truncate-end">{note}</Text>
              </Box>
              <Box width={5} flexShrink={0}>{pill(name)}</Box>
            </Box>
          </Button>
        </Box>
      )
    }

    const help = (
      <Box flexDirection="row" justifyContent="space-between" width={outer}>
        <Text color={INK.muted}>
          <Text color={INK.blue}>↑↓ enter</Text>{' switch  '}
          <Text color={INK.blue}>esc</Text>{' back to chat'}
        </Text>
        {count > 0 && (
          <Button key="all-off" plain hotkey="x" label="Turn all off" onPress={() => allOff($)}>
            <Text color={INK.red}>all off</Text>
          </Button>
        )}
      </Box>
    )
    const half = isSplit ? Math.ceil(ordered.length / 2) : ordered.length

    return (
      <Box
        flexDirection="column"
        paddingX={1}
        width={e.props.bodyColumns}
        minHeight={Math.max(1, e.props.scroll?.bodyRows ?? 1)}
        backgroundColor={INK.panel}
      >
        <Box flexDirection="row" justifyContent="space-between" width={outer} backgroundColor={INK.blue}>
          <Text color={INK.dark} bold>{` ${HEADER_ICON}  Connectors`}</Text>
          <Text color={INK.dark} bold>{`${count} of ${labels.length} on `}</Text>
        </Box>
        <Text color={INK.muted} wrap="wrap">Choose what Claude can use in this session.</Text>
        {labels.length === 0 && (
          <Box marginTop={1}>
            <Text color={INK.soft} wrap="wrap">
              No connectors yet. Add them at claude.ai/customize/connectors.
            </Text>
          </Box>
        )}
        {isCompact && (
          <Box flexDirection="row" gap={4} marginY={1}>
            <Box flexDirection="column">{ordered.slice(0, half).map(row)}</Box>
            {isSplit && <Box flexDirection="column">{ordered.slice(half).map(row)}</Box>}
          </Box>
        )}
        {isCompact && help}
        {!isCompact && groups.map(group => (
          <Box flexDirection="column" marginTop={1}>
            <Text color={INK.mauve} bold>{group.title}</Text>
            {group.labels.map(row)}
          </Box>
        ))}
        {!isCompact && (
          <Box flexDirection="column" marginTop={1}>
            <Text color={INK.line}>{'─'.repeat(width)}</Text>
            {help}
          </Box>
        )}
      </Box>
    )
  })
}
