# claude-mods

Mods (plugins that change the interface) for Claude Code. Each folder is one mod.

| Mod | What it does |
|---|---|
| [connector-switch](connector-switch) | Keeps claude.ai connectors off until you switch them on in a pane |

## Install

In a Claude Code terminal session:

```text
/plugin install connector-switch --marketplace theothermartian/claude-mods
```

From a local clone:

```bash
claude plugin marketplace add /path/to/claude-mods
claude plugin install connector-switch@claude-mods
```

After an edit to a local clone, run `/reload-plugins` in Claude Code.
