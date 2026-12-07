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
const { MarkdownTocTools, cleanTitle } = require('../out/markdownTocTools');
const { MarkdownHeaderProvider } = require('../out/markdownHeaderProvider');

const sampleText = fs.readFileSync(path.join(__dirname, 'fixtures', 'sample.md'), 'utf8');
const mdUri = vscode.Uri.file('/docs/sample.md');
const mdDoc = makeDoc(mdUri, sampleText, 'markdown');

function setup() {
    const provider = new MarkdownHeaderProvider('test.selectHeader');
    const tools = new MarkdownTocTools(provider);
    const titles = async () => {
        const out = [];
        const walk = nodes => nodes.forEach(n => { out.push(n.label); walk(n.childNodes); });
        walk(await provider.getChildren());
        return out;
    };
    return { provider, tools, titles };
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
