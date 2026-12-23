# prompt-spotlight

![Two tables drawn by the mod](preview.png)

Draws two things in the Claude Code terminal, in the colours of your Ghostty theme:

- **Your messages:** a full-width band with a bar on the left and bold text.
- **Tables in replies:** a rounded frame, tinted header, striped rows, lines between columns and a coloured first column. Cells are terminal text, so you can select and copy them. Three rows of the frame are small pictures, for the rounded corners and the header padding; where the terminal shows no pictures, the frame is square.

It reads the Ghostty theme at the start of a session and each time you send a message. Light and dark pairs (`theme = light:A,dark:B`) work. Other terminals get Catppuccin Mocha colours.

## With other mods

- **cc-intelligent-ui** draws replies as pictures. In a reply with a table, this mod draws the table and Claude Code draws the text around it. A reply can go to cc-intelligent-ui once, so one part with math, an image or a Typst drawing is still a picture; with two or more such parts, cc-intelligent-ui draws the whole reply, its table too.
- **Its colours:** this mod writes the theme `ghostty-cards` for it. Choose it once with `/iui theme ghostty-cards`.
- **skins** also draws messages and tables. To go first, this mod is listed under `prependPlugins` in `~/.claude/settings.json`.

Tables in lists, quotes and code blocks are left alone.

## Files

| File | What it holds |
|---|---|
| `hooks/palette.ts` | Colour rules |
| `hooks/tables.ts` | Finds tables, sizes columns, wraps cells |
| `hooks/draw-table.tsx` | Draws a table |
| `hooks/strip.ts` | Draws the rounded frame rows as pictures |
| `hooks/register.tsx` | Message band, reading the Ghostty theme |
| `theme/` | Syntax files of cc-intelligent-ui's `claude-code` theme (MIT, see `theme/LICENSE`) |
