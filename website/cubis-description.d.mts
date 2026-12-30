export function formatDescription(html:string, mode?:'cubis'|'source'|'display'):string;
export function pasteDescription(event:ClipboardEvent, mode:'cubis'|'source'):boolean;
export function uniformDescription(editor:HTMLElement, html:string):void;
