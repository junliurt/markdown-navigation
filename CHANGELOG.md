# Change Log

All notable changes to this extension are documented in this file.

## [2.1.1] - 2026-12-07

### Fixed
- When a file is opened (for example at a search result), the section of the cursor is highlighted if the cursor is
  on screen; otherwise the section at the top of the visible area.

### Changed
- README: screenshot, and why this fork exists.
- Package details: author and homepage.

## [2.1.0] - 2026-12-07

### Added
- "You are here" highlight: the current section is highlighted with an accent bar.
  In the Text Editor it follows the cursor and scrolling; in the Markdown Editor it follows the place being edited
  and the clicked heading (VS Code shares no cursor or scroll position for the Markdown Editor).
- Follow-along: the panel scrolls to keep the highlighted heading in view; inside a collapsed section,
  the section is highlighted instead.
- Collapse All / Expand All buttons in the panel title bar. Collapsed sections are remembered per file.
- Settings `markdownNavigationEnhanced.fontFamily` and `markdownNavigationEnhanced.fontSize`.
- Keyboard navigation in the panel (arrows, Home/End, Left/Right to fold, Enter to jump).

### Changed
- The panel is now a webview with its own typography: clean system font by default, semibold top-level sections,
  muted deeper levels, theme colours from VS Code.

## [2.0.0] - 2026-12-07

First release of "Markdown Navigation (Enhanced)", an independent fork of AlanWalk's Markdown Navigation 1.0.3.
New extension ID, view ID and command ID, so it does not clash with the original extension if both are installed.

### Added
- Works in VS Code's visual Markdown Editor (a custom text editor): the panel reads the active editor tab,
  and clicking a heading jumps there through `vscode.openWith` with a selection.
- The panel refreshes when you switch tabs or editor groups, and while you type (debounced, 400 ms).
- Unit tests that run on plain Node with a mocked `vscode` module (`npm test`), on Linux, Windows and macOS via GitHub Actions.

### Fixed
- Clicking a heading could jump in another file: it moved the cursor in whichever text editor was active.
  It now jumps in the file the list belongs to.
- A `---` horizontal rule under a blank line, a heading, a list item or a table row was listed as an empty heading.
- Clicking a heading when no text editor was active threw
  `TypeError: Cannot set properties of undefined (setting 'selection')`.
- Heading labels showed raw Markdown: links, `**bold**`, `__bold__`, `` `code` `` and closing `#`s are now cleaned.
  Text inside backticks is kept exactly.
- A non-Markdown file in front now empties the panel instead of keeping the previous file's headings.

### Changed
- Requires VS Code 1.67 or later.
- Tooling: TypeScript 5 (strict), `@types/vscode`, `@vscode/vsce`; removed the deprecated `vscode` npm package.

## Original releases by Alan Walk

## [1.0.3] - 2018-04-18
- Fix description display

## [1.0.2] - 2018-04-17
- Fix header repeated

## [1.0.1] - 2018-04-16
- Only markdown document will show navigation tree
- Add chinese support

## [1.0.0] - 2018-04-16
- Initial release
