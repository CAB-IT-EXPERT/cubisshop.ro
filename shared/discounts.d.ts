import type { ShopPromotion, ShopPromotionPayload } from '../services/shopApi';

export type Status = 'active' | 'scheduled' | 'expired' | 'off';
export type Filter = 'all' | Status;
export const filters: Record<Filter, string>;
export const labels: Record<Status, string>;
export const usage: Record<ShopPromotion['usage_mode'], string>;
export function status(item: ShopPromotionPayload, now?: string): Status;
export function watchStatus(items: ShopPromotion[], refresh: () => void): () => void;
export function audience(item: ShopPromotion): string;
export function scope(item: ShopPromotionPayload): string;
export function normalize(value?: string | null): string;
export function shopTime(date?: Date): string;
export function validate(draft: ShopPromotionPayload): { step: number; message: string } | null;
export function list(items: ShopPromotion[], query: string, filter: Filter, now?: string): {
  rows: { item: ShopPromotion; key: Status }[];
  counts: Record<Filter, number>;
  totals: { active: number; banners: number; applications: number; discount: number };
};
