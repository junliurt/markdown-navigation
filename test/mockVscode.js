'use strict';
// A tiny stand-in for the 'vscode' module, enough to run the extension's logic under plain Node.
const calls = { openWith: [], fired: 0 };

class Uri {
    constructor(path) { this.path = path; this.scheme = 'file'; }
    toString() { return 'file://' + this.path; }
    static file(p) { return new Uri(p); }
    static joinPath(base, ...parts) { return new Uri([base.path, ...parts].join('/')); }
}
class Position { constructor(line, character) { this.line = line; this.character = character; } }
class Selection {
    constructor(l1, c1, l2, c2) { this.anchor = new Position(l1, c1); this.active = new Position(l2, c2); this.start = this.anchor; }
}
class TabInputText { constructor(uri) { this.uri = uri; } }
class TabInputCustom { constructor(uri, viewType) { this.uri = uri; this.viewType = viewType; } }
class TreeItem { constructor(label, collapsibleState) { this.label = label; this.collapsibleState = collapsibleState; } }
class EventEmitter {
    constructor() { this.event = () => ({ dispose() { } }); }
    fire() { calls.fired++; }
}

function makeDoc(uri, text, languageId) {
    const lines = text.split(/\r?\n/);
    return { uri, languageId, lineCount: lines.length, lineAt: i => ({ text: lines[i] }) };
}

const state = { activeTab: undefined, textDocuments: [], visibleTextEditors: [] };

const vscode = {
    Uri, Position, Selection, TabInputText, TabInputCustom, TreeItem, EventEmitter,
    TreeItemCollapsibleState: { None: 0, Collapsed: 1, Expanded: 2 },
    TextEditorRevealType: { Default: 0, InCenter: 1, InCenterIfOutsideViewport: 2, AtTop: 3 },
    window: {
        tabGroups: { get activeTabGroup() { return { activeTab: state.activeTab }; } },
        get visibleTextEditors() { return state.visibleTextEditors; }
    },
    workspace: {
        get textDocuments() { return state.textDocuments; },
        openTextDocument: async uri => { throw new Error('not open: ' + uri); }
    },
    commands: {
        executeCommand: async (cmd, ...args) => { if (cmd === 'vscode.openWith') { calls.openWith.push(args); } }
    }
};

module.exports = { vscode, state, calls, makeDoc };
