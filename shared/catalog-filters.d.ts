export function editorHtml(): string;
export function loadPreviewIcons(host: string, q: string, group: string, page: number, send?: typeof fetch): Promise<import('../services/shopApi').CategoryIconPage>;
export function request(context: {
  base: string;
  token: string;
  preview?: { host: string; key?: string; fetch?: typeof fetch };
}, message: unknown): Promise<Record<string, unknown> | null>;
