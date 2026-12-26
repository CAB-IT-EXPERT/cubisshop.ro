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
export type SpecialHours = Day & { start: string; end: string; label: string; icon?: string };
export type ScheduleIcon = { id: string; name: string };
export const scheduleGroups: string[];
export function findScheduleIcons(query?: string, group?: string): ScheduleIcon[];
export function periodIcon(row: Pick<SpecialHours, 'icon' | 'label'>): ScheduleIcon | null;
export function scheduleIconSvg(id: string): string;
export type Schedule = { version: string; week: Day[]; specialHours: SpecialHours[]; phonePages: PageVisibility; whatsappPages: PageVisibility; whatsappDevice: FloatingDevice; whatsappVersion: string } & Record<Placement, boolean> & Floating;
export type PhoneState = {
  draft: Schedule | null; publishedWeek?: Day[]; phone: string; busy: boolean; conflict: boolean;
  error: string; saved: boolean; dirty: boolean; invalid: number;
};
export const placements: { key: Placement; name: string; hint: string }[];
export const options: { key: keyof Floating; name: string; choices: Record<string, string> }[];
export function placementPreview(key: Placement, enabled: boolean): string;
export function todayLabel(week: Day[], now?: Date, periods?: SpecialHours[]): string;
export const shortcuts: string[];
export function romanianTime(now?: Date): { date: string; time: string };
export const durations: number[];
export function lastDay(start: string, duration: number): string;
export function moveStart(period: SpecialHours, start: string): SpecialHours;
export function hours(day: Day): string;
export function periodLabel(row: SpecialHours, year?: boolean): string;
export function specialPreset(name?: string, today?: string): SpecialHours;
export function specialPreview(week: Day[], rows: SpecialHours[], index: number, input: SpecialHours): { error: string; details: string; note: string };
export const days: string[];
export function validDay(day: Day): boolean;
export function request(base: string, token: string, draft?: Schedule | WhatsAppPageRequest): Promise<Schedule | { error: string; conflict: boolean }>;
export function createEditor(api: {
  settings(draft?: Schedule): ReturnType<typeof request>;
  company(): Promise<{ phone?: string | null } | null>;
}, render: (state: PhoneState) => void): {
  load(): Promise<boolean>; save(): Promise<boolean>;
  saveSpecial(index: number, period: SpecialHours | null): Promise<boolean>;
  toggle(key: Placement): void; togglePage(key: PageKey): void; choose(key: keyof Floating, value: string): void;
  day(index: number, patch: Partial<Day>): void;
  weekdays(): void; reset(): void; dispose(): void;
};
