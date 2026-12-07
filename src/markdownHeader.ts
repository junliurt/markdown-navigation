'use strict';

export class MarkdownHeader {
    constructor(
        public title: string,
        public lineNum: number,
        public depth: number
    ) { }
}
