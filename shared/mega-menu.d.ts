import type { ShopCategory } from '../services/shopApi';

export type MegaMenuSettings = { desktop_px: number; compact_px: number; revision: number };
export type MegaMenuData = { categories: ShopCategory[]; mega_menu?: MegaMenuSettings };
export type MegaMenuMessage = { source?: string; type?: string; settings?: MegaMenuSettings };
export function editorHtml(): string;
export function reply(message: MegaMenuMessage, api: {
  getMegaMenu(): Promise<MegaMenuData>;
  saveMegaMenuSettings(settings: MegaMenuSettings): Promise<MegaMenuSettings>;
}): Promise<Record<string, unknown> | null>;
