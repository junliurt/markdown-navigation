'use strict';

import * as vscode from 'vscode';
import { MarkdownHeader } from './markdownHeader';
import { HeadingSink } from './markdownTocTools';

/** The font used when the setting is empty: clean system UI fonts, with CJK fallbacks. */
export const DEFAULT_FONT_STACK =
    '"Inter", "Segoe UI Variable Text", "Segoe UI", -apple-system, BlinkMacSystemFont, "Helvetica Neue", ' +
    '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';

export interface ViewStyle {
    fontFamily: string;
    fontSize: number;
}

/** Messages the panel page sends to the extension. */
type FromWebview = { type: 'ready' } | { type: 'reveal'; line: number };

function nonce(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let out = '';
    for (let i = 0; i < 32; i++) {
        out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return out;
}

/** The side panel: a small web page that lists the headings, highlights the current one and follows it. */
export class NavigationView implements vscode.WebviewViewProvider, HeadingSink {
    private view: vscode.WebviewView | undefined;
    private headings: MarkdownHeader[] = [];
    private sourceKey: string | undefined;
    private active: number | undefined;

    constructor(
        private readonly extensionUri: vscode.Uri,
        private readonly onReveal: (line: number) => void,
        private style: ViewStyle
    ) { }

    resolveWebviewView(view: vscode.WebviewView): void {
        this.view = view;
        const media = vscode.Uri.joinPath(this.extensionUri, 'media');
        view.webview.options = { enableScripts: true, localResourceRoots: [media] };
        view.webview.html = this.html(view.webview);
        view.webview.onDidReceiveMessage((message: FromWebview) => {
            if (message?.type === 'ready') {
                this.pushAll();
            } else if (message?.type === 'reveal' && Number.isInteger(message.line)) {
                this.onReveal(message.line);
            }
        });
        view.onDidChangeVisibility(() => {
            if (view.visible) {
                this.pushAll();
            }
        });
        view.onDidDispose(() => { this.view = undefined; });
    }

    setHeadings(headings: MarkdownHeader[], sourceKey: string | undefined): void {
        this.headings = headings;
        this.sourceKey = sourceKey;
        this.postHeadings();
    }

    setActive(headingLine: number | undefined): void {
        this.active = headingLine;
        this.post({ type: 'active', line: headingLine ?? null });
    }

    setStyle(style: ViewStyle): void {
        this.style = style;
        this.post({ type: 'style', fontFamily: style.fontFamily || DEFAULT_FONT_STACK, fontSize: style.fontSize });
    }

    collapseAll(): void { this.post({ type: 'collapseAll' }); }
    expandAll(): void { this.post({ type: 'expandAll' }); }

    private pushAll() {
        this.setStyle(this.style);
        this.postHeadings();
        this.post({ type: 'active', line: this.active ?? null });
    }

    private postHeadings() {
        this.post({
            type: 'headings',
            key: this.sourceKey ?? null,
            items: this.headings.map(h => ({ title: h.title, line: h.lineNum, level: h.depth }))
        });
    }

    private post(message: unknown) {
        void this.view?.webview.postMessage(message);
    }

    html(webview: vscode.Webview): string {
        const media = vscode.Uri.joinPath(this.extensionUri, 'media');
        const css = webview.asWebviewUri(vscode.Uri.joinPath(media, 'nav.css'));
        const js = webview.asWebviewUri(vscode.Uri.joinPath(media, 'nav.js'));
        const n = nonce();
        return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; font-src ${webview.cspSource}; script-src 'nonce-${n}';">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="stylesheet" href="${css}">
<title>Markdown Navigation</title>
</head>
<body>
<div id="empty" class="empty">Open a Markdown file to see its headings.</div>
<ul id="tree" role="tree" aria-label="Headings"></ul>
<script nonce="${n}" src="${js}"></script>
</body>
</html>`;
    }
}
