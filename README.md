# Markdown Navigation (Continued)

A side panel that lists the headings of the Markdown file you are reading, as clean, clickable text
(no `#` / `##` marks), like the outline in Typora. Click a heading to jump to it.

This is a maintained fork of [AlanWalk/markdown-navigation](https://github.com/AlanWalk/markdown-navigation)
(MIT), which was last released in 2018 and is now archived. All credit for the original idea and code goes to Alan Walk.

![screenshot](./resources/screenshot.png)

## Why this fork?

VS Code's built-in **Outline** view shows Markdown headings with their `#` marks
(`## 1. Setup`, `### 1.1 Install`). That has been requested as a change since 2018
([microsoft/vscode#53992](https://github.com/microsoft/vscode/issues/53992)) and is still open.
The original Markdown Navigation extension showed clean headings, but it no longer worked well with current VS Code.

## What's new in this fork

| | Original 1.0.3 | This fork |
|---|---|---|
| Works in VS Code's visual **Markdown Editor** (custom editor) | No: panel empty, clicking a heading threw an error | Yes: list filled, click jumps to the heading |
| When the panel refreshes | Only on save / open | Also on tab switch and while typing (debounced) |
| `---` horizontal rule after a blank line | Shown as an empty heading | Ignored (it is not a heading) |
| Heading text | Raw: `[text](link)`, `**bold**`, `` `code` `` | Clean: `text`, `bold`, `code` |
| Panel when a non-Markdown file is in front | Kept the old list | Emptied; a webview, terminal or chat in front keeps the list |
| Tooling | TypeScript 2.6, deprecated `vscode` npm package | TypeScript 5 (strict), `@types/vscode`, `@vscode/vsce`, tests on plain Node |

## Usage

1. Open a `.md` file, in the text editor or in the Markdown Editor.
2. In the Explorer side bar, expand **Markdown Navigation**.
3. Click a heading to jump to it.

Tip: if you also use the built-in **Outline**, you can hide its "abc" icons with the setting
`outline.icons` (Outline: Icons). The `#` marks there cannot be switched off by a setting; see the issue above.

## Limits

- This is a separate panel. It does not change VS Code's built-in Outline view.
- Headings are found line by line (ATX `#` headings and setext `===` / `---` headings, skipping fenced code blocks).
  It is not a full CommonMark parser: for example, headings inside HTML blocks are still listed.
- Requires VS Code 1.67 or later (the tab API).

## Build from source

```bash
npm install
npm test          # compile + unit tests (no VS Code needed)
npx vsce package  # builds a .vsix you can install with "Extensions: Install from VSIX..."
```

## License

MIT. See [LICENSE](LICENSE). Original work © 2018 Alan Walk; changes in this fork © 2026 the fork's contributors.
