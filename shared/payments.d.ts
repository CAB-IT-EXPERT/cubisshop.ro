import type { ShopPaymentSettings } from '../services/shopApi';

export type PaymentDraft = Pick<ShopPaymentSettings, 'card_enabled' | 'cash_on_delivery_enabled' | 'card_label' | 'cash_on_delivery_label'>;
export type Method = {
  id: 'card' | 'cod';
  title: string;
  enabled: 'card_enabled' | 'cash_on_delivery_enabled';
  label: 'card_label' | 'cash_on_delivery_label';
  hint: string;
  detail: string;
};
export const methods: Method[];
export function draft(settings: PaymentDraft): PaymentDraft;
export function checkout(settings: ShopPaymentSettings, input: PaymentDraft): {
  values: PaymentDraft;
  visible: Method[];
  changed: boolean;
  error: string;
};
export function stripe(settings: ShopPaymentSettings): { mode: string; note: string };
export function elapsed(seconds: number): string;
