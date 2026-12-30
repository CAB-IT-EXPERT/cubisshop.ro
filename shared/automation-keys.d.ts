export type AutomationMessage = { source?: string; type?: string; seq?: number; body?: Record<string, unknown>; text?: string; forAi?: boolean };
export function editorHtml(): string;
export function reply(message: AutomationMessage, api: {
  automationKeys(body: Record<string, unknown>): Promise<Record<string, unknown>>;
  copy(text: string): Promise<void>;
}): Promise<Record<string, unknown> | null>;
