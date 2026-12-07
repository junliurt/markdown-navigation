'use strict';
// Run with: npm test   (compiles src/ to out/, then runs this file with node --test)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { vscode, state, calls, makeDoc } = require('./mockVscode');

const realLoad = Module._load;
Module._load = function (request, ...rest) {
    return request === 'vscode' ? vscode : realLoad.call(this, request, ...rest);
};
const { MarkdownTocTools, cleanTitle, headingLineAt } = require('../out/markdownTocTools');
const { NavigationView } = require('../out/navigationView');
const { buildTree } = require('../media/nav.js');

const sampleText = fs.readFileSync(path.join(__dirname, 'fixtures', 'sample.md'), 'utf8');
const mdUri = vscode.Uri.file('/docs/sample.md');
const mdDoc = makeDoc(mdUri, sampleText, 'markdown');

/** A fake panel that records what the extension sends to it. */
function setup() {
    const sink = {
        headings: [], key: undefined, active: 'never set', activeCalls: 0,
        setHeadings(h, key) { this.headings = h; this.key = key; },
        setActive(line) { this.active = line; this.activeCalls++; }
    };
    const tools = new MarkdownTocTools(sink);
    const titles = async () => sink.headings.map(h => h.title);
    return { sink, tools, titles };
}

test('headings: clean titles, setext headings, no rules or code-block lines', () => {
    const list = MarkdownTocTools.GetHeaderList(mdDoc).map(h => [h.depth, h.title, h.lineNum]);
    assert.deepStrictEqual(list, [
        [1, 'Document Title', 0],
        [2, '1. Setup with a link', 7],
        [3, '1.1 Install bold and code', 13],
        [2, 'Setext Subtitle', 20],
        [4, 'Closing hashes', 29]
    ]);
});

test('cleanTitle removes link syntax, bold, code marks and closing hashes', () => {
    assert.strictEqual(cleanTitle('[A](#a) **B** `C` __D__ ##'), 'A B C D');
    assert.strictEqual(cleanTitle('![img](x.png) text'), 'img text');
    assert.strictEqual(cleanTitle('6.3 Code: [`Blink.py`](code/Blink.py)'), '6.3 Code: Blink.py');
});

test('cleanTitle keeps text inside code spans exactly', () => {
    assert.strictEqual(cleanTitle('The `__init__` method'), 'The __init__ method');
    assert.strictEqual(cleanTitle('`a ** b` and **bold**'), 'a ** b and bold');
    assert.strictEqual(cleanTitle('``use `x` here``'), 'use `x` here');
    assert.strictEqual(cleanTitle('snake_case_name and 2 ** 3'), 'snake_case_name and 2 ** 3');
});

test('clicking a heading jumps in the file the list came from, not in another open file', async () => {
    const { tools } = setup();
    const otherUri = vscode.Uri.file('/docs/other.md');
    const otherDoc = makeDoc(otherUri, '# Other', 'markdown');
    const mk = doc => ({ document: doc, selection: undefined, revealRange() { } });
    const mdEditor = mk(mdDoc), otherEditor = mk(otherDoc);
    state.textDocuments = [mdDoc, otherDoc];
    state.visibleTextEditors = [otherEditor, mdEditor];
    state.activeTab = { input: new vscode.TabInputText(mdUri), group: { viewColumn: 1 } };
    await tools.updateToc();
    state.activeTab = { input: { viewType: 'webview' }, group: { viewColumn: 2 } }; // e.g. a preview or chat in front
    await tools.updateToc();
    await tools.revealLine(13);
    assert.strictEqual(mdEditor.selection.start.line, 13);
    assert.strictEqual(otherEditor.selection, undefined);
});

test('Markdown Editor (custom editor) tab: list is filled, click jumps via vscode.openWith', async () => {
    const { tools, titles } = setup();
    state.textDocuments = [mdDoc];
    state.activeTab = { input: new vscode.TabInputCustom(mdUri, 'vscode.markdown.editor'), group: { viewColumn: 1 } };
    await tools.updateToc();
    assert.strictEqual((await titles()).length, 5);

    calls.openWith.length = 0;
    await tools.revealLine(13);
    assert.strictEqual(calls.openWith.length, 1);
    const [uri, viewType, options] = calls.openWith[0];
    assert.strictEqual(uri, mdUri);
    assert.strictEqual(viewType, 'vscode.markdown.editor');
    assert.strictEqual(options.selection.start.line, 13);
    assert.strictEqual(options.viewColumn, 1);
    assert.strictEqual(options.preserveFocus, true);
});

test('Text editor tab: click moves the selection in the visible editor', async () => {
    const { tools } = setup();
    const editor = { document: mdDoc, selection: undefined, revealed: undefined,
        revealRange(sel, type) { this.revealed = [sel, type]; } };
    state.textDocuments = [mdDoc];
    state.visibleTextEditors = [editor];
    state.activeTab = { input: new vscode.TabInputText(mdUri), group: { viewColumn: 1 } };
    await tools.updateToc();
    calls.openWith.length = 0;
    await tools.revealLine(20);
    assert.strictEqual(editor.selection.start.line, 20);
    assert.strictEqual(editor.revealed[1], vscode.TextEditorRevealType.AtTop);
    assert.strictEqual(calls.openWith.length, 0);
});

test('a non-markdown file in front empties the list; a webview or terminal keeps it', async () => {
    const { tools, titles } = setup();
    state.textDocuments = [mdDoc];
    state.activeTab = { input: new vscode.TabInputText(mdUri), group: { viewColumn: 1 } };
    await tools.updateToc();
    assert.strictEqual((await titles()).length, 5);

    state.activeTab = { input: { viewType: 'webview' }, group: { viewColumn: 1 } }; // no uri: webview, chat, ...
    await tools.updateToc();
    assert.strictEqual((await titles()).length, 5);

    const pyUri = vscode.Uri.file('/docs/main.py');
    state.textDocuments = [mdDoc, makeDoc(pyUri, 'print(1)', 'python')];
    state.activeTab = { input: new vscode.TabInputText(pyUri), group: { viewColumn: 1 } };
    await tools.updateToc();
    assert.strictEqual((await titles()).length, 0);
});

test('typing in another file does not schedule a refresh', () => {
    const { tools } = setup();
    tools.onDocumentChanged({ document: { uri: vscode.Uri.file('/other.md') } });
    tools.dispose();
});

// ---- 2.1.0: current-heading highlight, follow-along, panel page ----

test('headingLineAt finds the section that contains a line', () => {
    const list = MarkdownTocTools.GetHeaderList(mdDoc);   // headings at lines 0, 7, 13, 20, 29
    assert.strictEqual(headingLineAt(list, 0), 0);
    assert.strictEqual(headingLineAt(list, 12), 7);
    assert.strictEqual(headingLineAt(list, 13), 13);
    assert.strictEqual(headingLineAt(list, 100), 29);
    assert.strictEqual(headingLineAt([], 5), undefined);
    const noTop = MarkdownTocTools.GetHeaderList(makeDoc(mdUri, 'intro\n\n## A', 'markdown'));
    assert.strictEqual(headingLineAt(noTop, 0), undefined);   // above the first heading: nothing highlighted
});

async function openInTextEditor(tools) {
    const editor = { document: mdDoc, selection: undefined, visibleRanges: [{ start: { line: 0 } }], revealRange() { } };
    state.textDocuments = [mdDoc];
    state.visibleTextEditors = [editor];
    state.activeTab = { input: new vscode.TabInputText(mdUri), group: { viewColumn: 1 } };
    await tools.updateToc();
    return editor;
}

test('Text Editor: highlight follows the cursor and the scroll position', async () => {
    const { sink, tools } = setup();
    const editor = await openInTextEditor(tools);
    assert.strictEqual(sink.active, 0);                       // top of the file: first heading
    tools.onSelectionChanged({ textEditor: editor, selections: [{ active: { line: 15 } }] });
    assert.strictEqual(sink.active, 13);
    tools.onVisibleRangesChanged({ textEditor: editor, visibleRanges: [{ start: { line: 21 } }] });
    assert.strictEqual(sink.active, 20);
    const calls = sink.activeCalls;
    tools.onSelectionChanged({ textEditor: editor, selections: [{ active: { line: 25 } }] });
    assert.strictEqual(sink.activeCalls, calls);              // same section: no message sent
});

test('events from another file do not move the highlight', async () => {
    const { sink, tools } = setup();
    await openInTextEditor(tools);
    const other = { document: makeDoc(vscode.Uri.file('/docs/other.md'), '# X', 'markdown') };
    tools.onSelectionChanged({ textEditor: other, selections: [{ active: { line: 29 } }] });
    assert.strictEqual(sink.active, 0);
});

test('Markdown Editor: highlight follows the place being edited and the clicked heading', async () => {
    const { sink, tools } = setup();
    state.textDocuments = [mdDoc];
    state.visibleTextEditors = [];
    state.activeTab = { input: new vscode.TabInputCustom(mdUri, 'vscode.markdown.editor'), group: { viewColumn: 1 } };
    await tools.updateToc();
    assert.strictEqual(sink.active, undefined);               // VS Code does not tell us where the Markdown Editor is
    await tools.revealLine(20);
    assert.strictEqual(sink.active, 20);
    tools.onDocumentChanged({ document: mdDoc, contentChanges: [{ range: { start: { line: 9 } } }] });
    await new Promise(r => setTimeout(r, 450));               // the refresh is debounced (400 ms)
    assert.strictEqual(sink.active, 7);
    tools.dispose();
});

test('panel page: buildTree nests headings by level and computes the indent', () => {
    const roots = buildTree([
        { title: 'A', line: 0, level: 1 }, { title: 'B', line: 2, level: 2 }, { title: 'C', line: 4, level: 4 },
        { title: 'D', line: 6, level: 2 }, { title: 'E', line: 8, level: 1 }
    ]);
    assert.deepStrictEqual(roots.map(n => n.title), ['A', 'E']);
    assert.deepStrictEqual(roots[0].children.map(n => n.title), ['B', 'D']);
    assert.strictEqual(roots[0].children[0].children[0].title, 'C');
    assert.strictEqual(roots[0].children[0].children[0].depth, 2);   // H4 under H2 under H1: indent 2, not 3
});

test('panel: sends headings and highlight to the page, and clicks come back as jumps', () => {
    const revealed = [];
    const view = new NavigationView(vscode.Uri.file('/ext'), line => revealed.push(line), { fontFamily: '', fontSize: 13 });
    const posted = [];
    let receive;
    const webview = {
        cspSource: 'vscode-resource:', options: undefined, html: '',
        asWebviewUri: u => u,
        postMessage: async m => { posted.push(m); return true; },
        onDidReceiveMessage: fn => { receive = fn; }
    };
    view.resolveWebviewView({ webview, visible: true, onDidChangeVisibility() { }, onDidDispose() { } });
    assert.match(webview.html, /Content-Security-Policy/);
    assert.match(webview.html, /script-src 'nonce-[A-Za-z0-9]{32}'/);
    assert.ok(!/unsafe-inline/.test(webview.html));
    receive({ type: 'ready' });
    const style = posted.find(m => m.type === 'style');
    assert.match(style.fontFamily, /Segoe UI/);              // empty setting -> clean default font stack
    view.setHeadings(MarkdownTocTools.GetHeaderList(mdDoc), mdUri.toString());
    const h = posted.filter(m => m.type === 'headings').pop();
    assert.strictEqual(h.items.length, 5);
    assert.deepStrictEqual(h.items[1], { title: '1. Setup with a link', line: 7, level: 2 });
    view.setActive(13);
    assert.deepStrictEqual(posted[posted.length - 1], { type: 'active', line: 13 });
    receive({ type: 'reveal', line: 13 });
    receive({ type: 'reveal', line: 'x' });                   // ignored: not a line number
    assert.deepStrictEqual(revealed, [13]);
});

test('opening a file: the cursor section is highlighted when the cursor is on screen, else the top of the view', async () => {
    const run = async (cursorLine, visible) => {
        const { sink, tools } = setup();
        state.textDocuments = [mdDoc];
        state.visibleTextEditors = [{ document: mdDoc, selection: { active: { line: cursorLine } }, visibleRanges: [visible], revealRange() { } }];
        state.activeTab = { input: new vscode.TabInputText(mdUri), group: { viewColumn: 1 } };
        await tools.updateToc();
        return sink.active;
    };
    assert.strictEqual(await run(15, { start: { line: 0 }, end: { line: 30 } }), 13);   // cursor visible -> its section
    assert.strictEqual(await run(2, { start: { line: 21 }, end: { line: 30 } }), 20);   // cursor off screen -> top of view
});
