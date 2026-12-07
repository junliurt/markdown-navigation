// Markdown Navigation (Enhanced): the panel page. Runs inside a VS Code webview.
// @ts-check
(function () {
    'use strict';

    /**
     * Nest a flat list of headings by level. `depth` is the indent: how many ancestors the heading has.
     * @param {{title: string, line: number, level: number}[]} items
     */
    function buildTree(items) {
        /** @type {any[]} */
        const roots = [];
        /** @type {any[]} */
        const stack = [];
        for (const item of items) {
            const node = { title: item.title, line: item.line, level: item.level, depth: 0, children: [] };
            while (stack.length > 0 && stack[stack.length - 1].level >= node.level) {
                stack.pop();
            }
            node.depth = stack.length;
            (stack.length > 0 ? stack[stack.length - 1].children : roots).push(node);
            stack.push(node);
        }
        return roots;
    }

    // Under Node (unit tests) only export the logic.
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { buildTree };
    }
    // @ts-ignore
    if (typeof acquireVsCodeApi !== 'function') {
        return;
    }

    // @ts-ignore
    const vscode = acquireVsCodeApi();
    const tree = /** @type {HTMLElement} */ (document.getElementById('tree'));
    const empty = /** @type {HTMLElement} */ (document.getElementById('empty'));
    /** @type {string | null} */
    let key = null;
    /** @type {number | null} */
    let active = null;
    /** @type {Map<number, HTMLElement>} line -> <li> */
    const items = new Map();
    /** Collapsed sections per file, kept while VS Code runs. */
    const saved = vscode.getState() || { collapsed: {} };

    const hasChildren = (/** @type {Element} */ li) => !!li.querySelector(':scope > ul');
    const rowOf = (/** @type {Element} */ li) => /** @type {HTMLElement} */ (li.querySelector(':scope > .row'));
    const parentItem = (/** @type {Element} */ li) => li.parentElement && li.parentElement.closest('li');

    function saveCollapsed() {
        if (!key) {
            return;
        }
        saved.collapsed[key] = Array.from(tree.querySelectorAll('li.collapsed'), li => Number(/** @type {HTMLElement} */ (li).dataset.line));
        vscode.setState(saved);
    }

    function setCollapsed(/** @type {Element} */ li, /** @type {boolean} */ collapsed) {
        if (hasChildren(li)) {
            li.classList.toggle('collapsed', collapsed);
            li.setAttribute('aria-expanded', String(!collapsed));
        }
    }

    function render(/** @type {{title: string, line: number, level: number}[]} */ list) {
        const scrollY = window.scrollY;
        const collapsed = new Set((key && saved.collapsed[key]) || []);
        items.clear();
        tree.textContent = '';
        const add = (/** @type {any} */ node, /** @type {HTMLElement} */ parent) => {
            const li = document.createElement('li');
            li.setAttribute('role', 'treeitem');
            li.dataset.line = String(node.line);
            const row = document.createElement('div');
            row.className = 'row h' + node.level;
            row.tabIndex = -1;
            row.title = node.title;
            row.style.setProperty('--depth', String(node.depth));
            const twisty = document.createElement('span');
            twisty.className = 'twisty' + (node.children.length > 0 ? ' has-children' : '');
            const label = document.createElement('span');
            label.className = 'label';
            label.textContent = node.title;
            row.append(twisty, label);
            li.append(row);
            if (node.children.length > 0) {
                const group = document.createElement('ul');
                group.setAttribute('role', 'group');
                node.children.forEach((/** @type {any} */ child) => add(child, group));
                li.append(group);
                setCollapsed(li, collapsed.has(node.line));
            }
            parent.append(li);
            items.set(node.line, li);
        };
        buildTree(list).forEach(node => add(node, tree));
        empty.textContent = key ? 'No headings in this file.' : 'Open a Markdown file to see its headings.';
        empty.classList.toggle('hidden', list.length > 0);
        const first = tree.querySelector('.row');
        if (first) {
            /** @type {HTMLElement} */ (first).tabIndex = 0;
        }
        window.scrollTo(0, scrollY);
        showActive(false);
    }

    /** Highlight the current section. If it is inside a collapsed section, highlight that section instead. */
    function showActive(/** @type {boolean} */ scroll) {
        tree.querySelectorAll('.row.active').forEach(row => {
            row.classList.remove('active');
            row.removeAttribute('aria-current');
        });
        const li = active === null ? undefined : items.get(active);
        if (!li) {
            return;
        }
        let target = li;
        for (let p = parentItem(li); p; p = parentItem(p)) {
            if (p.classList.contains('collapsed')) {
                target = /** @type {HTMLElement} */ (p);
            }
        }
        const row = rowOf(target);
        row.classList.add('active');
        row.setAttribute('aria-current', 'location');
        if (scroll) {
            row.scrollIntoView({ block: 'nearest' });
        }
    }

    function focusRow(/** @type {HTMLElement | null} */ row) {
        if (!row) {
            return;
        }
        tree.querySelectorAll('.row[tabindex="0"]').forEach(r => { /** @type {HTMLElement} */ (r).tabIndex = -1; });
        row.tabIndex = 0;
        row.focus();
    }

    function reveal(/** @type {Element} */ li) {
        vscode.postMessage({ type: 'reveal', line: Number(/** @type {HTMLElement} */ (li).dataset.line) });
    }

    tree.addEventListener('click', event => {
        const target = /** @type {HTMLElement} */ (event.target);
        const row = target.closest('.row');
        if (!row) {
            return;
        }
        const li = /** @type {HTMLElement} */ (row.parentElement);
        if (target.closest('.twisty.has-children')) {
            setCollapsed(li, !li.classList.contains('collapsed'));
            saveCollapsed();
            showActive(false);
            return;
        }
        focusRow(/** @type {HTMLElement} */ (row));
        reveal(li);
    });

    tree.addEventListener('keydown', event => {
        const row = /** @type {HTMLElement} */ (event.target).closest('.row');
        if (!row) {
            return;
        }
        const li = /** @type {HTMLElement} */ (row.parentElement);
        const rows = Array.from(tree.querySelectorAll('.row')).filter(r => /** @type {HTMLElement} */ (r).offsetParent !== null);
        const i = rows.indexOf(row);
        switch (event.key) {
            case 'ArrowDown': focusRow(/** @type {HTMLElement} */ (rows[i + 1] || null)); break;
            case 'ArrowUp': focusRow(/** @type {HTMLElement} */ (rows[i - 1] || null)); break;
            case 'Home': focusRow(/** @type {HTMLElement} */ (rows[0] || null)); break;
            case 'End': focusRow(/** @type {HTMLElement} */ (rows[rows.length - 1] || null)); break;
            case 'ArrowRight':
                if (hasChildren(li)) {
                    if (li.classList.contains('collapsed')) {
                        setCollapsed(li, false);
                        saveCollapsed();
                        showActive(false);
                    } else {
                        focusRow(/** @type {HTMLElement} */ (li.querySelector(':scope > ul > li > .row')));
                    }
                }
                break;
            case 'ArrowLeft':
                if (hasChildren(li) && !li.classList.contains('collapsed')) {
                    setCollapsed(li, true);
                    saveCollapsed();
                    showActive(false);
                } else {
                    const parent = parentItem(li);
                    if (parent) {
                        focusRow(rowOf(parent));
                    }
                }
                break;
            case 'Enter':
            case ' ':
                reveal(li);
                break;
            default:
                return;
        }
        event.preventDefault();
    });

    window.addEventListener('message', event => {
        const message = event.data || {};
        switch (message.type) {
            case 'headings':
                key = message.key;
                render(message.items || []);
                break;
            case 'active':
                active = message.line;
                showActive(true);
                break;
            case 'style':
                document.documentElement.style.setProperty('--nav-font', message.fontFamily);
                document.documentElement.style.setProperty('--nav-size', message.fontSize + 'px');
                break;
            case 'collapseAll':
            case 'expandAll':
                tree.querySelectorAll('li').forEach(li => setCollapsed(li, message.type === 'collapseAll'));
                saveCollapsed();
                showActive(true);
                break;
        }
    });

    vscode.postMessage({ type: 'ready' });
})();
