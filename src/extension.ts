'use strict';

import * as vscode from 'vscode';
import { MarkdownTocTools } from './markdownTocTools';
import { NavigationView, ViewStyle } from './navigationView';

export const VIEW_ID = 'markdownNavigationEnhanced';
const CONFIG = 'markdownNavigationEnhanced';

function readStyle(): ViewStyle {
    const config = vscode.workspace.getConfiguration(CONFIG);
    return {
        fontFamily: config.get<string>('fontFamily', '').trim(),
        fontSize: Math.min(24, Math.max(9, config.get<number>('fontSize', 13)))
    };
}

export function activate(context: vscode.ExtensionContext) {
    let tools: MarkdownTocTools | undefined;
    const view = new NavigationView(context.extensionUri, line => { void tools?.revealLine(line); }, readStyle());
    tools = new MarkdownTocTools(view);
    const markdownTocTools = tools;
    const refresh = () => { void markdownTocTools.updateToc(); };

    context.subscriptions.push(vscode.window.registerWebviewViewProvider(VIEW_ID, view));
    refresh();

    // Refresh when the file in front changes: text editors AND custom editors
    // (VS Code's visual "Markdown Editor" is a custom editor, so it has no activeTextEditor).
    context.subscriptions.push(vscode.workspace.onDidSaveTextDocument(refresh));
    context.subscriptions.push(vscode.workspace.onDidOpenTextDocument(refresh));
    context.subscriptions.push(vscode.window.onDidChangeActiveTextEditor(refresh));
    context.subscriptions.push(vscode.window.tabGroups.onDidChangeTabs(refresh));
    context.subscriptions.push(vscode.window.tabGroups.onDidChangeTabGroups(refresh));

    // Refresh while typing (debounced), and follow where the user is: cursor and scroll in the
    // Text Editor; the place being edited in the Markdown Editor.
    context.subscriptions.push(vscode.workspace.onDidChangeTextDocument(e => markdownTocTools.onDocumentChanged(e)));
    context.subscriptions.push(vscode.window.onDidChangeTextEditorSelection(e => markdownTocTools.onSelectionChanged(e)));
    context.subscriptions.push(vscode.window.onDidChangeTextEditorVisibleRanges(e => markdownTocTools.onVisibleRangesChanged(e)));

    context.subscriptions.push(vscode.commands.registerCommand(`${CONFIG}.collapseAll`, () => view.collapseAll()));
    context.subscriptions.push(vscode.commands.registerCommand(`${CONFIG}.expandAll`, () => view.expandAll()));
    context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(e => {
        if (e.affectsConfiguration(CONFIG)) {
            view.setStyle(readStyle());
        }
    }));

    context.subscriptions.push({ dispose: () => markdownTocTools.dispose() });
}

export function deactivate() { }
