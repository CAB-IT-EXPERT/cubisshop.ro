import type { ShopPaymentMethod, ShopPaymentSettings } from '../services/shopApi';

export type PaymentDraft = Pick<ShopPaymentSettings, 'card_enabled' | 'cash_on_delivery_enabled' | 'google_pay_enabled' | 'apple_pay_enabled' | 'card_label' | 'cash_on_delivery_label' | 'method_order' | 'first_order_method'>;
export type Method = {
  id: 'card' | 'cod' | 'google_pay' | 'apple_pay';
  value: ShopPaymentMethod;
  icon: { svg: string; width: number; height: number };
  title: string;
  enabled: 'card_enabled' | 'cash_on_delivery_enabled' | 'google_pay_enabled' | 'apple_pay_enabled';
  label: 'card_label' | 'cash_on_delivery_label' | null;
  hint: string;
  detail: string;
};
export const methods: Method[];
export function available(method: Method, settings: ShopPaymentSettings): boolean;
export function draft(settings: PaymentDraft): PaymentDraft;
export function move(input: PaymentDraft, value: ShopPaymentMethod, delta: number): PaymentDraft;
export function checkout(settings: ShopPaymentSettings, input: PaymentDraft): {
  values: PaymentDraft;
  ordered: Method[];
  selected: Method | undefined;
  visible: Method[];
  changed: boolean;
  error: string;
};
export function stripe(settings: ShopPaymentSettings): { mode: string; note: string };
export function elapsed(seconds: number): string;
