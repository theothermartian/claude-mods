/** claude.ai connectors, by the names /mcp lists (`claude.ai Gmail`). */
export type ConnectorNames = string[]

/** Why a connector did not switch on, in a few words, by connector name. */
export type ConnectorProblems = { name: string; text: string }[]

declare module 'claude-code' {
  interface PluginState {
    'connector-switch': {
      on: Shaped<ConnectorNames>
      busy: Shaped<ConnectorNames>
      problems: Shaped<ConnectorProblems>
    }
  }
}
