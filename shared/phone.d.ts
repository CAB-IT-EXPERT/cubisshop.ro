export type Placement = 'desktop' | 'menu' | 'floating';
type Floating = { floatingDevice: 'mobile' | 'desktop' | 'both'; floatingPages: 'home' | 'all' };
export type Day = { open: boolean; from: string; to: string };
export type Schedule = { version: string; week: Day[] } & Record<Placement, boolean> & Floating;
export type PhoneState = {
  draft: Schedule | null; phone: string; busy: boolean; conflict: boolean;
  error: string; saved: boolean; dirty: boolean; invalid: number;
};
export const placements: { key: Placement; name: string; hint: string }[];
export const options: { key: keyof Floating; name: string; choices: Record<string, string> }[];
export function placementPreview(key: Placement, enabled: boolean): string;
export function todayLabel(week: Day[], now?: Date): string;
export const days: string[];
export function validDay(day: Day): boolean;
export function request(base: string, token: string, draft?: Schedule): Promise<Schedule | { error: string; conflict: boolean }>;
export function createEditor(api: {
  settings(draft?: Schedule): ReturnType<typeof request>;
  company(): Promise<{ phone?: string | null } | null>;
}, render: (state: PhoneState) => void): {
  load(): Promise<boolean>; save(): Promise<boolean>;
  toggle(key: Placement): void; choose(key: keyof Floating, value: string): void;
  day(index: number, patch: Partial<Day>): void;
  weekdays(): void; reset(): void; dispose(): void;
};
