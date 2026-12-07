'use strict';

import * as vscode from 'vscode';
import { MarkdownHeaderProvider } from './markdownHeaderProvider';
import { MarkdownTocTools } from './markdownTocTools';

export const VIEW_ID = 'markdownNavigationContinued';
export const SELECT_HEADER_COMMAND = 'markdownNavigationContinued.selectHeader';

export function activate(context: vscode.ExtensionContext) {
    const markdownHeaderProvider = new MarkdownHeaderProvider(SELECT_HEADER_COMMAND);
    const markdownTocTools = new MarkdownTocTools(markdownHeaderProvider);
    const refresh = () => { void markdownTocTools.updateToc(); };
    refresh();

    context.subscriptions.push(vscode.window.registerTreeDataProvider(VIEW_ID, markdownHeaderProvider));

    // Refresh when the file in front changes: text editors AND custom editors
    // (VS Code's visual "Markdown Editor" is a custom editor, so it has no activeTextEditor).
    context.subscriptions.push(vscode.workspace.onDidSaveTextDocument(refresh));
    context.subscriptions.push(vscode.workspace.onDidOpenTextDocument(refresh));
    context.subscriptions.push(vscode.window.onDidChangeActiveTextEditor(refresh));
    context.subscriptions.push(vscode.window.tabGroups.onDidChangeTabs(refresh));
    context.subscriptions.push(vscode.window.tabGroups.onDidChangeTabGroups(refresh));

    // Refresh while typing (debounced), only for the file shown in the panel.
    context.subscriptions.push(vscode.workspace.onDidChangeTextDocument(e => markdownTocTools.onDocumentChanged(e)));

    context.subscriptions.push(vscode.commands.registerCommand(SELECT_HEADER_COMMAND,
        (lineNum: number) => markdownTocTools.revealLine(lineNum)));

    context.subscriptions.push({ dispose: () => markdownTocTools.dispose() });
}

export function deactivate() { }
