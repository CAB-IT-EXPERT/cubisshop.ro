import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { WebView } from 'react-native-webview';
import { html, widths, previewData } from '@/shared/delivery-preview';
import { SvgXml } from 'react-native-svg';
import {
  Ban, CircleAlert, CircleCheck, Eye, EyeOff, Info, Monitor, Package, Pencil, RotateCcw, Save, Smartphone, ZoomIn, ZoomOut,
} from 'lucide-react-native';
import { Theme } from '@/constants/colors';
import { SHOP_API_BASE, shopApi } from '@/services/shopApi';
import { categoryIconDraft, type CategoryIconDraft } from '@/shared/catalog';
import { changes, fields, request, shippingText, type Guide, type GuideKey } from '@/shared/delivery';
import { IconLibrary, IconPicture } from './ShopCatalogManager';

const { brand, border, surface, text, state } = Theme.colors;
const websiteBlue = '#006ae6';

function GuideIcon({ symbol, glyph }: { symbol: CategoryIconDraft; glyph: string }) {
  if (symbol.cleared) return <Ban size={21} color={text.secondary} />;
  if (symbol.key || symbol.uri) return <IconPicture value={symbol} size={24} />;
  return <SvgXml width={24} height={24} xml={`<svg viewBox="0 0 24 24" fill="none" stroke="${websiteBlue}"
    stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${glyph}</svg>`} />;
}

const previewSource = { html };
const devices = [
  { label: 'Telefon', Icon: Smartphone, desktop: false },
  { label: 'Calculator', Icon: Monitor, desktop: true },
];

function ProductPreview({ draft, shipping }: { draft: Guide; shipping: string }) {
  const [desktop, setDesktop] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [ready, setReady] = useState(false);
  const [height, setHeight] = useState(1);
  const frame = useRef<HTMLIFrameElement>(null);
  const native = useRef<WebView<unknown>>(null);
  const scroller = useRef<React.ElementRef<typeof ScrollView>>(null);

  function measure(data: { source: string; height: number }) {
    if (data?.source === 'delivery-height' && data.height > 0 && data.height < 5000) setHeight(data.height);
  }

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    function receive(event: MessageEvent) {
      if (event.source === frame.current?.contentWindow) measure(event.data);
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const message = previewData(draft, shipping, desktop);
    if (Platform.OS === 'web') frame.current?.contentWindow?.postMessage(message, '*');
    else native.current?.postMessage(JSON.stringify(message));
  }, [ready, desktop, draft, shipping]);

  return <View style={s.preview}>
    <View style={s.row}>
      <View style={s.modes}>
        {devices.map(({ label, Icon, desktop: mode }) => {
          const selected = desktop === mode;
          const color = selected ? brand.primaryText : text.secondary;
          return <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected }}
            style={[s.mode, selected && s.selected]} onPress={() => {
              setDesktop(mode);
              setZoom(false);
              scroller.current?.scrollTo({ x: 0, animated: false });
            }}>
            <Icon size={16} color={color} /><Text style={[s.link, { color }]}>{label}</Text>
          </Pressable>;
        })}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={zoom ? 'Încadrează' : 'Mărește la dimensiunea reală'}
        style={s.reset} onPress={() => setZoom(!zoom)}>
        {zoom ? <ZoomOut size={18} color={brand.primaryText} /> : <ZoomIn size={18} color={brand.primaryText} />}
      </Pressable>
    </View>
    <ScrollView horizontal ref={scroller} scrollEnabled={zoom} nestedScrollEnabled keyboardShouldPersistTaps="handled"
      contentContainerStyle={s.viewport} style={{ height: height + (zoom ? 8 : 0) }}>
      <View pointerEvents="none" style={{ height, width: zoom ? (desktop ? widths.desktop : widths.phone) : '100%' }}>
        {Platform.OS === 'web' ?
          <iframe ref={frame} title="Livrare și retur pe pagina de produs" srcDoc={html} sandbox="allow-scripts"
            referrerPolicy="no-referrer" onLoad={() => setReady(true)} style={{ width: '100%', height: '100%', border: 0 }} />
          : <WebView<unknown> ref={native} source={previewSource} originWhitelist={['*']} allowFileAccess={false}
            scrollEnabled={false} automaticallyAdjustContentInsets={false} setSupportMultipleWindows={false}
            onLoad={() => setReady(true)} onShouldStartLoadWithRequest={e => e.url === 'about:blank' || e.url.startsWith('data:text/html')}
            onMessage={e => measure(JSON.parse(e.nativeEvent.data))} />}
      </View>
    </ScrollView>
    {!ready && <ActivityIndicator color={brand.primaryText} />}
  </View>;
}

export default function ShopDeliveryManager({ token }: { token: string }) {
  const [original, setOriginal] = useState<Guide>();
  const [draft, setDraft] = useState<Guide>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [reload, setReload] = useState(0);
  const [picking, setPicking] = useState<GuideKey | null>(null);
  const [preview, setPreview] = useState(false);
  const [shipping, setShipping] = useState('');

  useEffect(() => {
    let active = true;
    setBusy(true);
    setError('');
    setSaved(false);
    request(SHOP_API_BASE, token).then(data => {
      if (active) { setOriginal(data); setDraft(data); }
    }).catch(e => {
      if (active) setError(e instanceof Error ? e.message : 'Nu am putut încărca informațiile.');
    }).finally(() => { if (active) setBusy(false); });
    shopApi.listShippingMethods(token).then(methods => {
      if (active) setShipping(shippingText(methods));
    }).catch(() => { /* Keep the automatic shipping hint if rates are unavailable. */ });
    return () => { active = false; };
  }, [token, reload]);

  const pending = original && draft ? changes(original, draft) : null;

  function edit(next: Guide) {
    setSaved(false);
    setError('');
    setDraft(next);
  }

  function chooseIcon(key: GuideKey, symbol: CategoryIconDraft) {
    if (draft) edit({ ...draft, icons: { ...draft.icons, [key]: { ...symbol, color: 'blue' } } });
    setPicking(null);
  }

  async function save() {
    if (busy || !pending) return;
    Keyboard.dismiss();
    setBusy(true);
    setError('');
    try {
      const updated = await request(SHOP_API_BASE, token, pending);
      setOriginal(updated);
      setDraft(updated);
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nu am putut salva modificările.');
    } finally { setBusy(false); }
  }

  const Toggle = preview ? EyeOff : Eye;
  const Status = error ? CircleAlert : saved ? CircleCheck : Info;
  const statusColor = error ? state.error : saved ? state.success : pending ? state.warning : text.secondary;
  const status = error || (saved ? 'Modificările au fost salvate.' : pending ? 'Modificări nesalvate'
    : 'Câmpurile goale folosesc valorile implicite.');

  return <View style={s.body}>
    <View style={s.card}>
      <LinearGradient colors={['#123c78', '#076fdc', '#0787eb']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.header}>
        <Package size={20} color={text.onBrand} />
        <Text style={s.heading}>{preview ? 'Previzualizare' : 'Pagina de produs'}</Text>
        <Pressable accessibilityRole="button" disabled={busy || !draft} style={s.toggle}
          onPress={() => { Keyboard.dismiss(); setPreview(!preview); }}>
          <Toggle size={16} color={brand.primaryText} />
          <Text style={s.link}>{preview ? 'Ascunde' : 'Previzualizare'}</Text>
        </Pressable>
      </LinearGradient>
      {draft && preview && <ProductPreview draft={draft} shipping={shipping} />}
      {draft && fields.map(({ key, title, hint, glyph }) => {
        const symbol = draft.icons[key];
        return <View key={key} style={s.section}>
          <View style={s.row}>
            <Pressable accessibilityRole="button" accessibilityLabel={'Alege iconița pentru ' + title} disabled={busy} style={s.tile}
              onPress={() => { Keyboard.dismiss(); setPicking(key); }}>
              <GuideIcon symbol={symbol} glyph={glyph} />
              <View style={s.badge}><Pencil size={10} color={websiteBlue} /></View>
            </Pressable>
            <TextInput accessibilityLabel={'Titlu pentru ' + title} editable={!busy} maxLength={60}
              style={[s.input, s.title, s.headingInput]} value={draft.titles[key]} placeholder={title}
              placeholderTextColor={text.muted} returnKeyType="done"
              onChangeText={value => edit({ ...draft, titles: { ...draft.titles, [key]: value } })} />
            {!!(symbol.key || symbol.uri || symbol.cleared) && <Pressable accessibilityRole="button" style={s.reset} disabled={busy}
              accessibilityLabel={'Revino la iconița implicită pentru ' + title}
              onPress={() => chooseIcon(key, categoryIconDraft())}>
              <RotateCcw size={18} color={brand.primaryText} />
            </Pressable>}
          </View>
          <View style={s.description}>
            <TextInput multiline maxLength={300} accessibilityLabel={'Descriere pentru ' + title} editable={!busy}
              value={draft[key]} placeholder={(key === 'delivery' && shipping) || hint} placeholderTextColor={text.muted} textAlignVertical="top"
              style={[s.input, s.multiline]} onChangeText={value => edit({ ...draft, [key]: value })} />
            <Text style={s.counter}>{draft[key].length} / 300</Text>
          </View>
        </View>;
      })}
      <View style={s.footer}>
        <View style={s.row}>
          {busy ? <ActivityIndicator size="small" color={brand.primaryText} /> : <Status size={16} color={statusColor} />}
          <Text accessibilityLiveRegion="polite" style={[s.status, { color: statusColor }]}>
            {busy ? (pending ? 'Se salvează…' : 'Se încarcă…') : status}
          </Text>
          {!!error && <Pressable accessibilityRole="button" disabled={busy} style={s.secondary} onPress={() => setReload(n => n + 1)}>
            <Text style={s.link}>Reîncarcă</Text>
          </Pressable>}
        </View>
        {draft && <View style={s.row}>
          {original && pending && <Pressable accessibilityRole="button" style={s.secondary} disabled={busy}
            onPress={() => edit(original)}><Text style={s.link}>Renunță</Text></Pressable>}
          <Pressable accessibilityRole="button" disabled={busy || !pending} onPress={save}
            style={[s.action, (busy || !pending) && s.disabled]}>
            <Save size={17} color={text.onBrand} /><Text style={s.button}>Salvează</Text>
          </Pressable>
        </View>}
      </View>
    </View>
    {draft && picking && <IconLibrary token={token} value={draft.icons[picking]}
      guideTitle={draft.titles[picking].trim() || original?.titles[picking]}
      onChoose={next => chooseIcon(picking, next)} onClose={() => setPicking(null)} />}
  </View>;
}

const s = StyleSheet.create({
  body: { padding: 12, maxWidth: 700, width: '100%', alignSelf: 'center' },
  card: { backgroundColor: surface.base, borderRadius: 19, overflow: 'hidden', borderWidth: 1, borderColor: border.default },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
  heading: { flex: 1, fontSize: 15, fontWeight: '700', color: text.onBrand },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: surface.base, paddingHorizontal: 10, minHeight: 38, borderRadius: 11 },
  section: { padding: 12, gap: 9, borderBottomWidth: 1, borderColor: border.subtle },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  tile: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: border.default },
  badge: { position: 'absolute', right: -4, bottom: -4, width: 19, height: 19, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: border.default, backgroundColor: surface.base },
  title: { fontSize: 16, color: text.primary, fontWeight: '700' },
  input: { paddingVertical: 8, paddingHorizontal: 11, backgroundColor: surface.subtle, borderRadius: 11, borderWidth: 1, borderColor: border.default },
  headingInput: { flex: 1, minWidth: 0, minHeight: 43 },
  reset: { alignItems: 'center', justifyContent: 'center', width: 40, height: 43, borderRadius: 11, backgroundColor: surface.brandSoft },
  description: { borderWidth: 1, borderColor: border.default, borderRadius: 11, backgroundColor: surface.subtle },
  multiline: { borderWidth: 0, fontSize: 14, lineHeight: 19, color: text.primary, minHeight: 54, paddingBottom: 2 },
  counter: { alignSelf: 'flex-end', color: text.secondary, fontSize: 11, paddingRight: 10, paddingBottom: 5, fontVariant: ['tabular-nums'] },
  preview: { gap: 14, padding: 12, borderBottomWidth: 1, borderColor: border.subtle },
  modes: { flex: 1, flexDirection: 'row', backgroundColor: surface.muted, padding: 4, borderRadius: 13 },
  mode: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 39, borderRadius: 10 },
  selected: { backgroundColor: surface.base, borderWidth: 1, borderColor: border.brandSoft },
  viewport: { flexGrow: 1, justifyContent: 'center' },
  footer: { padding: 12, gap: 10 },
  status: { flex: 1, fontSize: 13, lineHeight: 18 },
  secondary: { justifyContent: 'center', minHeight: 42, paddingHorizontal: 8 },
  link: { fontWeight: '700', fontSize: 13, color: brand.primaryText },
  action: { flex: 1, flexDirection: 'row', gap: 8, minHeight: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: brand.primaryAction, borderRadius: 12 },
  disabled: { opacity: 0.58 },
  button: { color: text.onBrand, fontWeight: '700', fontSize: 15 },
});
