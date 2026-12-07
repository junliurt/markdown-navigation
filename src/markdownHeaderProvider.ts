'use strict';

import * as vscode from 'vscode';
import { MarkdownHeader } from './markdownHeader';

export class MarkdownHeaderNode extends vscode.TreeItem {
    constructor(
        label: string,
        collapsibleState: vscode.TreeItemCollapsibleState,
        public depth: number,
        command: vscode.Command,
        public childNodes: MarkdownHeaderNode[]
    ) {
        super(label, collapsibleState);
        this.command = command;
    }
}

export class MarkdownHeaderProvider implements vscode.TreeDataProvider<MarkdownHeaderNode> {
    private tree: MarkdownHeaderNode[] = [];
    private onHeaderListChanged = new vscode.EventEmitter<MarkdownHeaderNode | undefined>();
    readonly onDidChangeTreeData: vscode.Event<MarkdownHeaderNode | undefined> = this.onHeaderListChanged.event;

    constructor(private selectHeaderCommand: string) { }

    getTreeItem(element: MarkdownHeaderNode): MarkdownHeaderNode {
        return element;
    }

    getChildren(element?: MarkdownHeaderNode): Thenable<MarkdownHeaderNode[]> {
        return Promise.resolve(element ? element.childNodes : this.tree);
    }

    SetHeaderList(headerList: MarkdownHeader[]) {
        this.tree = [];
        const rootStack: MarkdownHeaderNode[] = [];
        headerList.forEach(header => {
            while (rootStack.length > 0 && rootStack[rootStack.length - 1].depth >= header.depth) {
                rootStack.pop();
            }
            const headerNode = this.generateNode(header);
            if (rootStack.length > 0) {
                rootStack[rootStack.length - 1].childNodes.push(headerNode);
            } else {
                this.tree.push(headerNode);
            }
            rootStack.push(headerNode);
        });
        this.tree.forEach(node => this.refreshNodeCollapsibleState(node));
        this.onHeaderListChanged.fire(undefined);
    }

    private refreshNodeCollapsibleState(node: MarkdownHeaderNode) {
        if (node.childNodes.length > 0) {
            node.collapsibleState = vscode.TreeItemCollapsibleState.Expanded;
            node.childNodes.forEach(childNode => this.refreshNodeCollapsibleState(childNode));
        }
    }

    private generateNode(header: MarkdownHeader): MarkdownHeaderNode {
        return new MarkdownHeaderNode(
            header.title,
            vscode.TreeItemCollapsibleState.None,
            header.depth,
            {
                command: this.selectHeaderCommand,
                title: 'Select Header',
                arguments: [header.lineNum]
            },
            []
        );
    }
}
