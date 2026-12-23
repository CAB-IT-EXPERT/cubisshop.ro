import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Image, type ImageProps, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export type BrandSlot = 'icon' | 'logo';
export type BrandChanges = Partial<Record<BrandSlot, string | null>>;
type Branding = Record<BrandSlot, string | null> & { version: string };
const bundled = {
  icon: require('../assets/images/cubis-shop-icon.png'),
  logo: require('../assets/images/cubis-shop-logo.png'),
};
const original: Branding = { version: '', icon: null, logo: null };
const cacheKey = 'cubisshop.branding.v1';
const endpoint = (process.env.EXPO_PUBLIC_SHOP_API_URL || 'https://cubisshop.ro/shop-api').replace(/\/$/, '') + '/branding-api.php';

function validate(data: Branding): Branding {
  if (!/^[a-f0-9]{64}$/.test(data?.version)) throw new Error('Serviciul de personalizare este indisponibil.');
  for (const key of ['icon', 'logo'] as const) {
    const url = data[key];
    const prefix = 'https://cubisshop.ro/shop-api/uploads/branding/' + key + '-';
    if (url !== null && (!url?.startsWith(prefix) ||
        !/^[a-f0-9]{32}\.png$/.test(url.slice(prefix.length)))) throw new Error('Adresă imagine invalidă.');
  }
  return { version: data.version, icon: data.icon, logo: data.logo };
}

async function cache(data: Branding) {
  const serialized = JSON.stringify(data);
  if (Platform.OS === 'web') localStorage.setItem(cacheKey, serialized);
  else await SecureStore.setItemAsync(cacheKey, serialized);
}

export class BrandConflict extends Error {}
type Update = { token: string; version: string; images: BrandChanges };
const BrandingContext = createContext({
  current: original,
  available: false,
  request: async (_update?: Update) => original,
});
export const useBranding = () => useContext(BrandingContext);

export function BrandingProvider({ children }: React.PropsWithChildren) {
  const [current, setCurrent] = useState(original);
  const [available, setAvailable] = useState(false);
  const sequence = useRef(0);
  const saving = useRef(false);

  const request = useCallback(async (update?: Update) => {
    if (saving.current) throw new Error('Salvarea este în curs.');
    saving.current = Boolean(update);
    const id = ++sequence.current;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), update ? 45000 : 10000);
    try {
      const response = await fetch(endpoint, {
        signal: controller.signal, cache: 'no-store',
        ...(update ? {
          method: 'POST',
          headers: { 'X-Auth-Token': update.token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ version: update.version, images: update.images }),
        } : {}),
      });
      const data = await response.json().catch(() => null);
      if (response.status === 409) throw new BrandConflict(data?.error);
      if (!response.ok) throw new Error(data?.error || 'Serviciul de personalizare este indisponibil.');
      const next = validate(data);
      if (id === sequence.current) {
        setCurrent(next);
        setAvailable(true);
        if (Platform.OS === 'web' && typeof document !== 'undefined') {
          const tab = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
          if (tab) {
            tab.dataset.originalIcon ??= tab.href;
            tab.href = next.icon || tab.dataset.originalIcon;
          }
        }
        cache(next).catch(() => {});
      }
      return next;
    } catch (error) {
      if (!update && id === sequence.current) setAvailable(false);
      throw error;
    } finally {
      clearTimeout(timer);
      if (update) saving.current = false;
    }
  }, []);

  useEffect(() => {
    async function restore() {
      const entry = Platform.OS === 'web' ? localStorage.getItem(cacheKey) : await SecureStore.getItemAsync(cacheKey);
      if (entry) {
        const previous = validate(JSON.parse(entry));
        setCurrent(value => value.version ? value : previous);
      }
    }
    restore().catch(() => {});
    const reload = () => request().catch(() => {});
    reload();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') reload(); });
    return () => subscription.remove();
  }, [request]);
  return <BrandingContext.Provider value={{ current, available, request }}>{children}</BrandingContext.Provider>;
}

// Passing null previews a reset. Omitting preview uses the last published image.
export function BrandImage({ kind = 'icon', preview, ...props }: Omit<ImageProps, 'source'> & {
  kind?: BrandSlot; preview?: string | null;
}) {
  const { current } = useBranding();
  const uri = preview === undefined ? current[kind] : preview;
  const [failed, setFailed] = useState<string | null>(null);
  const remote = uri && uri !== failed;
  return <Image {...props} resizeMode="contain" source={remote ? { uri } : bundled[kind]}
    onError={remote ? () => setFailed(uri) : undefined} />;
}
