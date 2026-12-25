export function editorHtml(): string;
export function request(context: {
  base: string;
  token: string;
  send?: typeof fetch;
}, message: unknown): Promise<Record<string, unknown> | null>;
