import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { ChevronRight, Phone, RefreshCw } from 'lucide-react-native';
import { Theme } from '@/constants/colors';
import { shopApi, SHOP_API_BASE } from '@/services/shopApi';
import { createWhatsAppPages, request, type WhatsAppPageState } from '@/shared/phone';
import ShopFloatingPages, { FloatingDevices } from './ShopFloatingPages';
import { createSettings, logoPath, type WhatsAppState } from '@/shared/whatsapp';

const { brand, border, surface, text } = Theme.colors;
const { regular, bold } = Theme.typography;

export function WhatsAppLogo({ size = 24, color = '#fff' }: { size?: number; color?: string }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><Path fill={color} d={logoPath} /></Svg>;
}

export default function ShopWhatsAppManager({ token, onConfigure }: { token: string; onConfigure: () => void }) {
  const controller = useRef<ReturnType<typeof createSettings> | null>(null);
  const pageController = useRef<ReturnType<typeof createWhatsAppPages> | null>(null);
  const [pages, setPages] = useState<WhatsAppPageState>({ device: 'both', values: null, busy: true, error: '' });
  const [{ settings, busy: companyBusy, error: companyError }, setStatus] = useState<{
    settings: WhatsAppState | null; busy: boolean; error: string;
  }>({ settings: null, busy: true, error: '' });

  useEffect(() => {
    const model = createSettings({
      getCompanySettings: () => shopApi.getCompanySettings(token),
      updateCompanySettings: (id, payload) => shopApi.updateCompanySettings(token, id, payload),
    }, (settings, busy, error) => setStatus({ settings, busy, error }));
    const pageModel = createWhatsAppPages(draft => request(SHOP_API_BASE, token, draft), setPages);
    pageController.current = pageModel;
    controller.current = model;
    function refresh() {
      void model.refresh();
      void pageModel.refresh();
    }
    refresh();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') refresh();
    }, 30000);
    return () => {
      clearInterval(interval);
      subscription.remove();
      pageModel.dispose();
      pageController.current = null;
      model.dispose();
      controller.current = null;
    };
  }, [token]);

  const busy = companyBusy || pages.busy;
  const error = companyError || pages.error;
  const enabled = !!settings?.enabled;
  const label = busy ? (settings ? 'Se salvează…' : 'Se încarcă…') : !settings ? 'Indisponibil' :
    enabled ? 'Activ pe site' : 'Inactiv';
  return (
    <View style={s.page}>
      <View style={s.card}>
        <View style={s.row}>
          <View style={s.mark}><WhatsAppLogo size={28} /></View>
          <View style={s.copy}>
            <Text style={s.title}>Buton de WhatsApp</Text>
            <Text accessibilityLiveRegion="polite" style={[s.status, enabled && s.active]}>{label}</Text>
          </View>
          {busy && !settings ? <ActivityIndicator color={brand.primaryAction} /> :
            <Switch accessibilityLabel="Buton de WhatsApp" accessibilityRole="switch"
              accessibilityHint={settings?.reason || 'Schimbarea se salvează automat în Datele firmei.'}
              value={enabled} disabled={busy || !settings?.available}
              trackColor={{ false: '#ccd7e4', true: '#10ad61' }} thumbColor="#fff"
              onValueChange={() => void controller.current?.toggle()} />}
        </View>
        <Text style={s.hint}>Alege pe ce dispozitive și pagini apare butonul flotant.</Text>
        <View style={s.contact}>
          <View style={s.row}>
            <View style={s.phone}><Phone color={brand.primaryText} size={19} /></View>
            <View style={s.copy}>
              <Text style={s.label}>Telefonul firmei</Text>
              <Text selectable style={s.number}>{settings ? settings.phone || 'Necompletat' : '—'}</Text>
            </View>
          </View>
          {settings?.reason ? <Text style={s.reason}>{settings.reason}</Text> : null}
          <Pressable accessibilityRole="button" accessibilityLabel="Configurează" disabled={busy}
            accessibilityHint="Deschide câmpul Telefon din Datele firmei" onPress={onConfigure}
            style={({ pressed }) => [s.action, pressed && s.pressed, busy && s.busy]}>
            <Text style={s.actionText}>Configurează</Text>
            <ChevronRight size={17} color={brand.primaryText} />
          </Pressable>
        </View>
        {pages.values && <>
          <FloatingDevices value={pages.device} disabled={busy || !!pages.error}
            onChange={device => void pageController.current?.choose(device)} />
          <ShopFloatingPages values={pages.values} active={enabled}
            disabled={busy || !!pages.error} onToggle={key => void pageController.current?.toggle(key)} />
        </>}
      </View>
      {error ? <View style={s.error}>
        <Text accessibilityRole="alert" style={s.errorText}>{error}</Text>
        <Pressable accessibilityRole="button" onPress={() => { void controller.current?.refresh(); void pageController.current?.refresh(); }} style={s.retry}>
          <RefreshCw size={15} color={brand.primaryText} /><Text style={s.actionText}>Reîncarcă</Text>
        </Pressable>
      </View> : null}
      <Text style={s.foot}>Modificările se salvează automat.</Text>
    </View>
  );
}

const s = StyleSheet.create({
  page: { margin: 14, marginTop: 18, maxWidth: 620, gap: 12 },
  card: { padding: 17, borderWidth: 1, borderColor: border.default, borderRadius: 20, backgroundColor: surface.base },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mark: { width: 48, height: 48, backgroundColor: '#16b960', borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  title: { fontFamily: bold, fontSize: 16, letterSpacing: -0.35, color: text.primary },
  status: { fontFamily: bold, color: text.secondary, fontSize: 12 },
  active: { color: '#078049' },
  hint: { marginVertical: 15, fontFamily: regular, fontSize: 13, lineHeight: 20, color: text.secondary },
  contact: { borderTopWidth: 1, borderColor: border.default, paddingTop: 16, gap: 13 },
  phone: { width: 40, height: 40, borderRadius: 13, backgroundColor: surface.brandSoft, alignItems: 'center', justifyContent: 'center' },
  label: { color: text.secondary, fontSize: 12, fontFamily: regular },
  number: { color: text.primary, fontFamily: bold, fontSize: 16 },
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: surface.brandSoft, borderRadius: 13, minHeight: 46 },
  actionText: { fontSize: 14, fontFamily: bold, color: brand.primaryText },
  pressed: { opacity: 0.72 },
  busy: { opacity: 0.52 },
  reason: { color: '#86580c', backgroundColor: '#fff7e5', padding: 11, borderRadius: 11, fontFamily: regular, fontSize: 12, lineHeight: 18 },
  foot: { textAlign: 'center', color: text.secondary, fontFamily: regular, fontSize: 12, lineHeight: 18, paddingHorizontal: 10 },
  error: { borderRadius: 14, padding: 14, paddingBottom: 4, backgroundColor: surface.base, borderWidth: 1, borderColor: border.default },
  errorText: { fontSize: 13, lineHeight: 19, color: Theme.colors.state.error, fontFamily: regular },
  retry: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 6 },
});
