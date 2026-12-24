export type Placement = 'desktop' | 'menu' | 'floating';
export type FloatingDevice = 'mobile' | 'desktop' | 'both';
export const devices: Record<FloatingDevice, string>;
type Floating = { floatingDevice: FloatingDevice; floatingPages: 'home' | 'all' };
export type PageKey = 'home' | 'catalog' | 'product' | 'cart' | 'checkout';
export type PageVisibility = Record<PageKey, boolean>;
export type WhatsAppPageState = { device: FloatingDevice; values: PageVisibility | null; busy: boolean; error: string };
export const pages: { key: PageKey; name: string; label: string; path: string }[];
export type WhatsAppPageRequest = { scope: 'whatsapp'; version: string; whatsappDevice: FloatingDevice; whatsappPages: PageVisibility };
export function createWhatsAppPages(settings: (draft?: WhatsAppPageRequest) => ReturnType<typeof request>,
  render: (state: WhatsAppPageState) => void): {
  refresh(): Promise<void>; toggle(key: PageKey): Promise<void>; choose(device: FloatingDevice): Promise<void>; dispose(): void;
};
export type Day = { open: boolean; from: string; to: string };
export type Schedule = { version: string; week: Day[]; phonePages: PageVisibility; whatsappPages: PageVisibility; whatsappDevice: FloatingDevice; whatsappVersion: string } & Record<Placement, boolean> & Floating;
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
export function request(base: string, token: string, draft?: Schedule | WhatsAppPageRequest): Promise<Schedule | { error: string; conflict: boolean }>;
export function createEditor(api: {
  settings(draft?: Schedule): ReturnType<typeof request>;
  company(): Promise<{ phone?: string | null } | null>;
}, render: (state: PhoneState) => void): {
  load(): Promise<boolean>; save(): Promise<boolean>;
  toggle(key: Placement): void; togglePage(key: PageKey): void; choose(key: keyof Floating, value: string): void;
  day(index: number, patch: Partial<Day>): void;
  weekdays(): void; reset(): void; dispose(): void;
};
