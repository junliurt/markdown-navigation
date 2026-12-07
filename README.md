# Markdown Navigation (Enhanced)

A side panel that lists the headings of the Markdown file you are working on as clean, clickable text,
without the `#` / `##` marks. Click a heading to jump to it.

![Markdown Navigation (Enhanced): the heading panel next to a Markdown file, highlighting the section the cursor is in](resources/screenshot.png)

This is an **independent fork** of [AlanWalk/markdown-navigation](https://github.com/AlanWalk/markdown-navigation)
(MIT licence). It is not affiliated with the original author. All credit for the original idea and code goes to Alan Walk.
The original was last released in April 2018 (version 1.0.3), and its GitHub repository has been archived since 2019.
Since then VS Code has changed a lot, and version 1.0.3 now has errors with it (see
[the table below](#what-was-wrong-in-103-and-how-this-fork-fixes-it)). Because the original is no longer maintained,
and an archived repository cannot accept fixes, this fork exists to fix those errors and keep the extension working.

## Why this fork?

VS Code's built-in **Outline** view shows Markdown headings with their `#` marks (`## 1. Setup`, `### 1.1 Install`).
A request to remove them has been open since 2018
([microsoft/vscode#53992](https://github.com/microsoft/vscode/issues/53992)).
Markdown Navigation 1.0.3 shows clean headings, but with current VS Code it has several problems, listed below.

## What was wrong in 1.0.3, and how this fork fixes it

| # | Problem in 1.0.3 | What you saw | Cause | Fix in this fork |
|---|---|---|---|---|
| 1 | Did not work in VS Code's visual **Markdown Editor** | Empty panel. Clicking a heading did nothing and logged `TypeError: Cannot set properties of undefined (setting 'selection')` | It read only `vscode.window.activeTextEditor`. The Markdown Editor is a *custom text editor*, so `activeTextEditor` is `undefined` while it is in front | The panel reads the **active editor tab** (`TabInputText` or `TabInputCustom`) to find the file. Clicking a heading in the Markdown Editor uses `vscode.openWith` with a selection, so the editor jumps to that line |
| 2 | Refreshed only when a file was **opened or saved** | After switching tabs, the panel kept the previous file's headings (or stayed empty) until you saved | It listened only to `onDidOpenTextDocument` and `onDidSaveTextDocument` | Also refreshes on tab switch (`tabGroups.onDidChangeTabs`), editor change, and while you type (debounced, 400 ms) |
| 3 | A click could jump in the **wrong file** | With file A's headings listed and file B in front, clicking moved the cursor in file B | It always moved the cursor in whichever text editor was active | The panel remembers which file its list belongs to, and jumps in that file |
| 4 | `---` lines listed as **empty headings** | Blank entries in the list | Any `---` line was taken as a heading underline (setext), even a horizontal rule after a blank line | `---` / `===` count as an underline only when the line above is plain text (not blank, not a heading, list item, quote or table row) |
| 5 | **Raw Markdown** in heading labels | `[Blink.py](code/Blink.py)`, `**bold**`, `` `code` `` shown as typed | No clean-up of the heading text | Links show their text, bold markers and backticks are removed, closing `#`s are removed. Text inside backticks is kept exactly (`` `__init__` `` stays `__init__`) |
| 6 | Panel showed headings while a **non-Markdown file** was in front | Old headings next to a `.py` file | No refresh on tab switch | A non-Markdown file empties the panel. A webview, terminal or chat in front keeps the list |
| 7 | Outdated build tooling (for developers) | Did not build cleanly | TypeScript 2.6 and the deprecated `vscode` npm package | TypeScript 5 (strict), `@types/vscode`, `@vscode/vsce`. Unit tests run on plain Node with a mocked `vscode` module, on Linux, Windows and macOS (GitHub Actions) |

Like 1.0.3, this extension only **reads** your files. It does not insert a table of contents or number your headings.

## Features

- **Clean headings:** no `#` marks, no Markdown syntax; links show their text.
- **Clear typography:** top-level sections in semibold, subsections regular, deeper levels smaller and muted.
  Uses a clean system font by default (Inter if installed, otherwise Segoe UI, San Francisco or Helvetica,
  with Chinese fallbacks). You can choose your own font and size.
- **"You are here" highlight:** the section you are reading is highlighted, with an accent bar.
  - In the **Text Editor** it follows your cursor and your scrolling.
  - In the **Markdown Editor** it follows the place you are editing and the heading you clicked (see Limits).
- **Follow-along:** the panel scrolls itself to keep the highlighted heading in view.
  If that heading is inside a collapsed section, the section is highlighted instead.
- **Collapse All / Expand All** buttons in the panel's title bar. Collapsed sections are remembered per file.
- **Keyboard:** arrow keys move, Left/Right fold and unfold, Enter jumps.
- Works in the Text Editor and in VS Code's visual **Markdown Editor**.

## Usage

1. Open a `.md` file, in the text editor or in the Markdown Editor.
2. In the Explorer side bar, expand **Markdown Navigation**.
3. Click a heading to jump to it.

**If you also have the original Markdown Navigation installed,** disable it (Extensions view → Markdown Navigation by
AlanWalk → Disable). Otherwise you will see two panels with the same name.

### Settings

| Setting | Default | What it does |
|---|---|---|
| `markdownNavigationEnhanced.fontFamily` | empty (clean system font) | Font for the panel, for example `"Georgia", serif` |
| `markdownNavigationEnhanced.fontSize` | `13` | Font size in pixels (9–24) |

Tip: if you also use the built-in **Outline**, you can hide its "abc" icons with the setting `outline.icons`.
The `#` marks there cannot be switched off by a setting; see the issue above.

## Limits

- This is a separate panel. It does not change VS Code's built-in Outline view.
- **Markdown Editor highlight:** VS Code does not share the Markdown Editor's cursor or scroll position with
  extensions. So there, the highlight follows only what the extension can see: the place you edit, and the heading
  you click in the panel. Scrolling alone does not move it. (In the Text Editor, cursor and scrolling are both followed.)
- While a Markdown **preview** is in front, the panel keeps the last list, and clicking a heading jumps in the editor, not in the preview.
- Headings are found line by line (ATX `#` headings and setext `===` / `---` headings, skipping fenced code blocks).
  It is not a full CommonMark parser: for example, headings inside HTML blocks are still listed.
- Requires VS Code 1.67 or later (the tab API). Not available in vscode.dev / github.dev.

## Build from source

```bash
npm install
npm test          # compile + unit tests (no VS Code needed)
npx vsce package  # builds a .vsix you can install with "Extensions: Install from VSIX..."
```

## License

MIT. See [LICENSE](LICENSE). Original work © 2018 Alan Walk; changes in this fork © 2026 junliurt.
