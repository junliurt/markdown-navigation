'use strict';

import * as vscode from 'vscode';
import { CodeBlockChecker } from './codeBlockChecker';
import { MarkdownHeader } from './markdownHeader';

const REGEXP_HEADER = /^(\#{1,6})\s*(.+)/;
const REGEXP_SPECIAL_HEADER_1 = /^=+$/;
const REGEXP_SPECIAL_HEADER_2 = /^-+$/;
// A line that cannot be the text of a setext heading: list item, quote, table row.
const REGEXP_NOT_SETEXT_TEXT = /^\s*([-*+>|]|\d+\.)\s/;
const REGEXP_MARKDOWN_EXT = /\.(md|mkd|mkdn|mdwn|mdown|markdown|markdn|mdtxt|mdtext)$/i;

/** Bold markers around text (`**bold**`, `__bold__`) -> `bold`. Unpaired markers stay, as they do when rendered. */
function stripBold(text: string): string {
    return text
        .replace(/\*\*(?=\S)(.*?\S)\*\*/g, '$1')
        .replace(/__(?=\S)(.*?\S)__/g, '$1');
}

/**
 * The heading text as a reader sees it: `[text](link)` -> `text`, bold markers removed, backticks removed,
 * closing `#`s removed. Text inside a code span is kept exactly, so `` `__init__` `` stays `__init__`.
 */
export function cleanTitle(text: string): string {
    const source = text
        .replace(/\s+#+\s*$/, '')
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1');
    const codeSpan = /(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g;
    let result = '';
    let last = 0;
    let match: RegExpExecArray | null;
    while ((match = codeSpan.exec(source)) !== null) {
        let code = match[2];
        if (code.length > 2 && code.startsWith(' ') && code.endsWith(' ')) {
            code = code.slice(1, -1); // CommonMark: one space of padding is not part of the code
        }
        result += stripBold(source.slice(last, match.index)) + code;
        last = match.index + match[0].length;
    }
    result += stripBold(source.slice(last));
    return result.trim();
}

/** The line of the heading whose section contains `line`, or undefined if `line` is above the first heading. */
export function headingLineAt(headings: MarkdownHeader[], line: number): number | undefined {
    let found: number | undefined;
    for (const h of headings) {
        if (h.lineNum > line) {
            break;
        }
        found = h.lineNum;
    }
    return found;
}

/** Where the panel shows the headings (the webview view, or a fake in tests). */
export interface HeadingSink {
    setHeadings(headings: MarkdownHeader[], sourceKey: string | undefined): void;
    setActive(headingLine: number | undefined): void;
}

/** The markdown file whose headings the panel shows. `viewType` is set when a custom editor shows it. */
interface Source {
    uri: vscode.Uri;
    viewType: string | undefined;
    viewColumn: vscode.ViewColumn | undefined;
}

export class MarkdownTocTools {
    private current: Source | undefined;
    private headings: MarkdownHeader[] = [];
    private lastLine: number | undefined;      // where the user is in the current file (cursor, scroll or edit)
    private activeHeading: number | undefined; // heading line shown as "you are here"
    private updateId = 0;
    private changeTimer: ReturnType<typeof setTimeout> | undefined;

    constructor(private sink: HeadingSink) { }

    /**
     * Which markdown file is in front? Reads the active editor TAB rather than activeTextEditor,
     * so it also works for the visual "Markdown Editor" (a custom text editor).
     *   Source & { doc }  a markdown file
     *   null              a non-markdown file is in front -> empty list
     *   undefined         something else (webview, terminal, chat, ...) -> keep the current list
     */
    private async findSource(): Promise<(Source & { doc: vscode.TextDocument }) | null | undefined> {
        const tab = vscode.window.tabGroups.activeTabGroup.activeTab;
        const input = tab?.input;
        const isCustom = input instanceof vscode.TabInputCustom;
        const isText = input instanceof vscode.TabInputText;
        if (!tab || !(isCustom || isText)) {
            return undefined;
        }
        const uri = (input as vscode.TabInputCustom | vscode.TabInputText).uri;
        let doc = vscode.workspace.textDocuments.find(d => d.uri.toString() === uri.toString());
        const isMarkdown = (doc && doc.languageId === 'markdown') || REGEXP_MARKDOWN_EXT.test(uri.path);
        if (!isMarkdown) {
            return null;
        }
        if (!doc) {
            try {
                doc = await vscode.workspace.openTextDocument(uri);
            } catch {
                return undefined;
            }
        }
        return {
            uri,
            viewType: isCustom ? (input as vscode.TabInputCustom).viewType : undefined,
            viewColumn: tab.group.viewColumn,
            doc
        };
    }

    public async updateToc(): Promise<void> {
        const id = ++this.updateId;
        const source = await this.findSource();
        if (id !== this.updateId || source === undefined) {
            return; // a newer update started, or nothing relevant is in front
        }
        if (source === null) {
            this.current = undefined;
            this.headings = [];
            this.lastLine = undefined;
            this.activeHeading = undefined;
            this.sink.setHeadings([], undefined);
            this.sink.setActive(undefined);
            return;
        }
        const sameFile = this.current?.uri.toString() === source.uri.toString();
        this.current = { uri: source.uri, viewType: source.viewType, viewColumn: source.viewColumn };
        this.headings = MarkdownTocTools.GetHeaderList(source.doc);
        if (!sameFile) {
            this.lastLine = this.textEditorPosition();
        }
        this.sink.setHeadings(this.headings, source.uri.toString());
        // The panel was redrawn: always send the highlight, also "none", so no stale highlight remains.
        this.activeHeading = this.lastLine === undefined ? undefined : headingLineAt(this.headings, this.lastLine);
        this.sink.setActive(this.activeHeading);
    }

    /**
     * Where the user is in the current file, if a text editor shows it: the cursor line when the cursor is
     * on screen (e.g. a file opened at a search result), otherwise the top of the visible area.
     */
    private textEditorPosition(): number | undefined {
        if (!this.current || this.current.viewType) {
            return undefined;
        }
        const uri = this.current.uri.toString();
        const editor = vscode.window.visibleTextEditors.find(e => e.document.uri.toString() === uri);
        if (!editor) {
            return undefined;
        }
        const cursor = editor.selection?.active.line;
        const ranges = editor.visibleRanges ?? [];
        if (cursor !== undefined && ranges.some(r => r.start.line <= cursor && cursor <= (r.end?.line ?? r.start.line))) {
            return cursor;
        }
        return ranges[0]?.start.line ?? cursor;
    }

    private isCurrent(uri: vscode.Uri): boolean {
        return !!this.current && uri.toString() === this.current.uri.toString();
    }

    /** Remember where the user is, and move the "you are here" highlight if the section changed. */
    private setLine(line: number | undefined) {
        this.lastLine = line;
        const heading = line === undefined ? undefined : headingLineAt(this.headings, line);
        if (heading !== this.activeHeading) {
            this.activeHeading = heading;
            this.sink.setActive(heading);
        }
    }

    /** Text Editor: the cursor moved. */
    public onSelectionChanged(event: vscode.TextEditorSelectionChangeEvent) {
        if (this.isCurrent(event.textEditor.document.uri) && event.selections.length > 0) {
            this.setLine(event.selections[0].active.line);
        }
    }

    /** Text Editor: the view scrolled. Like a reading outline, follow the top of the visible area. */
    public onVisibleRangesChanged(event: vscode.TextEditorVisibleRangesChangeEvent) {
        if (this.isCurrent(event.textEditor.document.uri) && event.visibleRanges.length > 0) {
            this.setLine(event.visibleRanges[0].start.line);
        }
    }

    /**
     * The file changed (typing in the Text Editor or in the Markdown Editor). Refresh the list (debounced),
     * and highlight the section being edited: for the Markdown Editor this is the only position VS Code shares.
     */
    public onDocumentChanged(event: vscode.TextDocumentChangeEvent) {
        if (!this.isCurrent(event.document.uri)) {
            return;
        }
        if (event.contentChanges.length > 0) {
            this.lastLine = event.contentChanges[0].range.start.line;
        }
        if (this.changeTimer) {
            clearTimeout(this.changeTimer);
        }
        this.changeTimer = setTimeout(() => { void this.updateToc(); }, 400);
    }

    /** Jump to a heading in the file the panel shows, in a text editor or in a custom (Markdown) editor. */
    public async revealLine(lineNum: number): Promise<void> {
        const cur = this.current;
        if (!cur) {
            return;
        }
        this.setLine(lineNum);
        const selection = new vscode.Selection(lineNum, 0, lineNum, 0);
        if (!cur.viewType) {
            const editor = vscode.window.visibleTextEditors.find(e => e.document.uri.toString() === cur.uri.toString());
            if (editor) {
                editor.selection = selection;
                editor.revealRange(selection, vscode.TextEditorRevealType.AtTop);
                return;
            }
        }
        // Custom editor (or a text editor that is no longer visible): ask VS Code to show
        // this file in the same kind of editor, at that line.
        await vscode.commands.executeCommand('vscode.openWith', cur.uri, cur.viewType ?? 'default', {
            viewColumn: cur.viewColumn,
            selection,
            preserveFocus: true
        });
    }

    public dispose() {
        if (this.changeTimer) {
            clearTimeout(this.changeTimer);
        }
    }

    public static GetHeaderList(doc: Pick<vscode.TextDocument, 'lineCount' | 'lineAt'>): MarkdownHeader[] {
        const headerList: MarkdownHeader[] = [];
        const codeBlockChecker = new CodeBlockChecker();

        for (let lineNum = 0; lineNum < doc.lineCount; ++lineNum) {
            const lineText = doc.lineAt(lineNum).text;

            // Skip code blocks
            if (codeBlockChecker.pushAndCheck(lineText)) {
                continue;
            }

            // Setext heading (text underlined with === or ---). Only if the line above is plain text:
            // a "---" under a blank line, a "#" heading, a list item or a table row is a horizontal rule.
            if (lineNum > 0) {
                const lastLineNum = lineNum - 1;
                const lastLineText = doc.lineAt(lastLineNum).text;
                const lastIsText = lastLineText.trim() !== ''
                    && !REGEXP_HEADER.test(lastLineText)
                    && !REGEXP_NOT_SETEXT_TEXT.test(lastLineText);
                if (lastIsText && REGEXP_SPECIAL_HEADER_1.test(lineText)) {
                    headerList.push(new MarkdownHeader(cleanTitle(lastLineText), lastLineNum, 1));
                    continue;
                } else if (lastIsText && REGEXP_SPECIAL_HEADER_2.test(lineText)) {
                    headerList.push(new MarkdownHeader(cleanTitle(lastLineText), lastLineNum, 2));
                    continue;
                }
            }

            const headerResult = lineText.match(REGEXP_HEADER);
            if (headerResult) {
                headerList.push(new MarkdownHeader(cleanTitle(headerResult[2]), lineNum, headerResult[1].length));
            }
        }
        return headerList;
    }
}
