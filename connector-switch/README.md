# connector-switch

Every claude.ai connector (Gmail, Google Drive and so on) starts off in each terminal session. Switch on only the ones a chat needs, without leaving the chat.

Press `ctrl+x`, then `c`, or run `/connectors`. In the pane:

- Click a row, press its number, or press Enter: switch that connector
- `x`: switch all off
- `Esc`: back to the chat

## Limits

- Choices last for one session.
- "Off" hides a connector's tools from Claude. The connection stays open until the session ends.
- It is written to do nothing in the desktop app and in `claude -p` (not tested there).
- Colors are fixed to Catppuccin Mocha. Icons need a Nerd Font.
- Tested on Claude Code 2.1.357.
