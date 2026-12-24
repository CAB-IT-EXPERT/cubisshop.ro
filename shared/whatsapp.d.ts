import type { ShopCompanySettings } from '../services/shopApi';

export type WhatsAppState = {
  id: number;
  phone: string;
  available: boolean;
  enabled: boolean;
  reason: string;
};
export const logoPath: string;
export function validPhone(phone?: string | null): boolean;
export function createSettings(api: {
  getCompanySettings(): Promise<ShopCompanySettings | null>;
  updateCompanySettings(id: number, company: ShopCompanySettings): Promise<ShopCompanySettings>;
}, render: (settings: WhatsAppState | null, busy: boolean, error: string) => void): {
  refresh(): Promise<void>;
  toggle(): Promise<void>;
  dispose(): void;
};
