import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Check, ChevronUp, Images, Info, Upload } from 'lucide-react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Theme } from '@/constants/colors';
import { BrandConflict, BrandImage, type BrandChanges, type BrandSlot, useBranding } from '@/contexts/BrandingContext';

const slots = [
  { key: 'icon', label: 'Siglă', hint: 'Favicon, meniu și aplicații', width: 1024, height: 1024 },
  { key: 'logo', label: 'Logo complet', hint: 'Meniu, subsol, e-mailuri și aplicații', width: 1200, height: 800 },
] as const;
const { brand, border, surface, text, state } = Theme.colors;

async function selectPng(slot: typeof slots[number]) {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'image/png', multiple: false, copyToCacheDirectory: true, base64: true,
  });
  if (result.canceled) return;
  const asset = result.assets[0];
  const limit = 2 * 1024 * 1024;
  try {
    if (asset.size && asset.size > limit) throw new Error('Imaginea depășește 2 MB.');
    const data = Platform.OS === 'web' ? asset.base64 : 'data:image/png;base64,' + await new File(asset.uri).base64();
    if (!data?.startsWith('data:image/png;base64,iVBORw0KGgo')) throw new Error('Alege un fișier PNG valid.');
    if (data.length > 22 + Math.ceil(limit / 3) * 4) throw new Error('Imaginea depășește 2 MB.');
    const [width, height] = await new Promise<[number, number]>((resolve, reject) => {
      Image.getSize(data, (w, h) => resolve([w, h]), () => reject(new Error('Fișierul PNG nu poate fi citit.')));
    });
    const horizontal = slot.key === 'logo' && width >= 200 && width <= 2400 && width >= 4 * height && width <= 5 * height;
    if (!horizontal && (width !== slot.width || height !== slot.height)) {
      const sizes = slot.key === 'logo' ? '301 × 62, 1204 × 248 sau 1200 × 800' : slot.width + ' × ' + slot.height;
      throw new Error(slot.label + ' — ai ales ' + width + ' × ' + height + ' px. Alege ' + sizes + ' px.');
    }
    return data;
  } finally {
    if (Platform.OS === 'web' && asset.uri.startsWith('blob:')) URL.revokeObjectURL(asset.uri);
  }
}

export default function ShopBrandingManager({ token }: { token: string }) {
  const { current, available, request } = useBranding();
  const [images, setImages] = useState<BrandChanges>({});
  const [baseVersion, setBaseVersion] = useState('');
  const [busy, setBusy] = useState<'loading' | 'reading' | 'saving' | null>('loading');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const [height, setHeight] = useState(0);
  const progress = useRef(new Animated.Value(1)).current;
  const changed = Object.keys(images).length > 0;
  const stale = conflict || (changed && baseVersion !== current.version);
  const locked = Boolean(busy || stale || !available);

  async function reload() {
    setBusy('loading');
    setError('');
    setMessage('');
    setImages({});
    setConflict(false);
    try { await request(); }
    catch { setError('Imaginile nu au putut fi încărcate. Reîncearcă.'); }
    finally { setBusy(null); }
  }
  useEffect(() => {
    request().catch(() => setError('Imaginile nu au putut fi încărcate. Reîncearcă.')).finally(() => setBusy(null));
  }, [request]);

  function edit(key: BrandSlot, data: string | null | undefined) {
    if (!changed) setBaseVersion(current.version);
    const next = { ...images };
    if (data === undefined) delete next[key];
    else next[key] = data;
    setImages(next);
    setError('');
    setMessage('');
  }
  async function pick(slot: typeof slots[number]) {
    setBusy('reading');
    setError('');
    try {
      const data = await selectPng(slot);
      if (data) edit(slot.key, data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Imaginea nu poate fi citită.');
    } finally { setBusy(null); }
  }
  async function save() {
    if (locked || !changed) return;
    setBusy('saving');
    setError('');
    try {
      await request({ token, version: baseVersion, images });
      setImages({});
      setMessage('Modificările au fost salvate.');
    } catch (e) {
      if (e instanceof BrandConflict) setConflict(true);
      else setError(e instanceof Error && e.name === 'Error' ? e.message : 'Salvarea nu a fost confirmată. Verifică rețeaua și reîncearcă.');
    } finally { setBusy(null); }
  }
  function toggle() {
    setExpanded(!expanded);
    Animated.timing(progress, {
      toValue: expanded ? 0 : 1, duration: 230, easing: Easing.inOut(Easing.cubic), useNativeDriver: false,
    }).start();
  }
  const alert = stale ? 'Imaginile au fost schimbate de pe alt dispozitiv. Reîncarcă pagina înainte de a salva.' : error;
  const note = alert || message || (changed ? 'Previzualizare · modificări nesalvate' : '');
  return (
    <View style={s.card}>
      <TouchableOpacity style={s.header} onPress={toggle} accessibilityRole="button" accessibilityState={{ expanded }}>
        <Images size={21} color={brand.primaryText} />
        <Text style={s.heading}>Imaginile magazinului</Text>
        <Animated.View style={{ transform: [{ rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['180deg', '0deg'] }) }] }}>
          <ChevronUp size={20} color={brand.primaryText} />
        </Animated.View>
      </TouchableOpacity>
      <Animated.View pointerEvents={expanded ? 'auto' : 'none'} accessibilityElementsHidden={!expanded}
        importantForAccessibility={expanded ? 'auto' : 'no-hide-descendants'}
        style={{ overflow: 'hidden', opacity: progress, height: height ? progress.interpolate({ inputRange: [0, 1], outputRange: [0, height] }) : undefined }}>
        <View style={height ? s.measure : undefined} onLayout={e => setHeight(Math.ceil(e.nativeEvent.layout.height))}>
          {slots.map(slot => {
            const editing = slot.key in images;
            const clearLabel = editing ? 'Anulează' : 'Revino la original';
            return (
              <View key={slot.key} style={s.row}>
                <View style={s.preview}>
                  <BrandImage kind={slot.key} preview={images[slot.key]} style={s.art} accessibilityLabel={slot.label} />
                </View>
                <View style={s.copy}>
                  <Text style={s.title}>{slot.label}</Text>
                  <Text style={s.caption}>{slot.hint}</Text>
                  <Text style={s.dimensions}>{slot.key === 'logo' ? '301 × 62 sau 1204 × 248 px' : slot.width + ' × ' + slot.height + ' px'}</Text>
                  {slot.key === 'logo' && <Text style={s.caption}>Se acceptă și 1200 × 800 px.</Text>}
                  {(editing || current[slot.key]) && (
                    <TouchableOpacity accessibilityRole="button" disabled={locked} onPress={() => edit(slot.key, editing ? undefined : null)}>
                      <Text style={s.link}>{clearLabel}</Text>
                    </TouchableOpacity>
                  )}
                </View>
                <TouchableOpacity style={[s.action, locked && s.disabled]} accessibilityRole="button"
                  accessibilityLabel={'Schimbă ' + slot.label.toLowerCase()} disabled={locked} onPress={() => pick(slot)}>
                  <Upload size={20} color={brand.primaryText} />
                </TouchableOpacity>
              </View>
            );
          })}
          <View style={s.footer}>
            <View style={s.info}><Info size={15} color={text.secondary} /><Text style={s.caption}>PNG · maximum 2 MB per imagine</Text></View>
            {note ? <Text accessibilityLiveRegion="polite" style={[s.caption, alert ? s.error : message ? s.success : null]}>{note}</Text> : null}
            {!busy && (!available || stale) ? (
              <TouchableOpacity style={s.save} accessibilityRole="button" onPress={reload}><Text style={s.buttonText}>Reîncarcă</Text></TouchableOpacity>
            ) : (
              <TouchableOpacity style={[s.save, (locked || !changed) && s.disabled]} accessibilityRole="button" disabled={locked || !changed} onPress={save}>
                <Check size={19} color={text.onBrand} strokeWidth={2.5} />
                <Text style={s.buttonText}>{busy === 'saving' ? 'Se salvează…' : busy === 'loading' ? 'Se încarcă…' : 'Salvează'}</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { margin: 14, marginTop: 13, maxWidth: 620, backgroundColor: surface.base, borderRadius: 20, borderWidth: 1, borderColor: border.default },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, minHeight: 48 },
  heading: { flex: 1, color: text.primary, fontSize: 16, fontWeight: '700', letterSpacing: -0.35 },
  measure: { position: 'absolute', top: 0, left: 0, right: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 14, paddingVertical: 10, borderTopWidth: 1, borderColor: border.subtle },
  preview: { width: 62, height: 56, backgroundColor: surface.subtle, borderRadius: 13, borderWidth: 1, borderColor: border.default, alignItems: 'center', justifyContent: 'center' },
  art: { width: 52, height: 47 },
  copy: { flex: 1, gap: 2 },
  title: { color: text.primary, fontSize: 15, fontWeight: '700', letterSpacing: -0.3 },
  caption: { color: text.secondary, fontSize: 12, lineHeight: 17, flexShrink: 1 },
  dimensions: { color: brand.primaryText, fontSize: 12, fontWeight: '700', marginTop: 2 },
  link: { fontSize: 12, fontWeight: '600', paddingVertical: 6, color: brand.primaryText },
  action: { width: 44, height: 44, borderRadius: 13, borderWidth: 1, borderColor: border.brandSoft, backgroundColor: surface.brandSoft, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.55 },
  footer: { padding: 12, gap: 8, borderTopWidth: 1, borderColor: border.subtle },
  info: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  save: { minHeight: 44, backgroundColor: brand.primaryAction, borderRadius: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  buttonText: { color: text.onBrand, fontSize: 15, fontWeight: '700' },
  error: { color: state.error },
  success: { color: state.success },
});
