import React, { useEffect, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ProductInput, ProductLabel } from '@/components/ShopProductControls';
import { Banknote, Hash, Eye, Check, ChevronDown, ChevronUp, Layers, Plus, Star, Trash2, Image as PhotoIcon, Palette, Type } from 'lucide-react-native';
import { shopApi, type ShopVariant } from '@/services/shopApi';

type Photo = { key: string; preview_uri: string };
const palette = [["Negru","#20232B"],["Gri","#9FA9B7"],["Alb","#FFFFFF"],["Bej","#DDC8A8"],["Roșu","#E73942"],["Portocaliu","#FF821D"],["Galben","#FFD047"],["Verde","#169769"],["Turcoaz","#18BFC7"],["Albastru","#1671DE"],["Mov","#8358D4"],["Roz","#F18DAF"]];
const modes = ['Fotografii', 'Culoare', 'Doar text'] as const;
type DraftRow = { mode: typeof modes[number]; color: string; id?: string; value: string; sku: string; price: string; photos: string[] };
export type VariantDraft = { attribute: string; rows: DraftRow[] };

type EditorVariant = Pick<ShopVariant, 'attribute' | 'value' | 'sku' | 'color' | 'image_ids'> & {id?:string;price:string|number|null};
export function variantDraft(rows: EditorVariant[] = []): VariantDraft {
  return {
    attribute: rows[0]?.attribute ?? '',
    rows: rows.map(row => ({
      id: row.id, value: row.value, sku: row.sku || '', price: String(row.price ?? ''),
      photos: row.image_ids, color: row.color || '',
      mode: row.image_ids.length ? 'Fotografii' : row.color ? 'Culoare' : 'Doar text',
    })),
  };
}

export function variantPayload(draft: VariantDraft, images: Photo[], warehouse: string) {
  const values = new Set<string>();
  return draft.rows.map(row => {
    const value = row.value.trim();
    const attribute = draft.attribute.trim();
    const price = row.price.trim().replace(',', '.');
    if (!attribute || !value) throw new Error('Completează atributul și denumirea fiecărei opțiuni.');
    if (values.has(value.toLowerCase())) throw new Error(`Opțiunea „${value}” apare de două ori.`);
    values.add(value.toLowerCase());
    if (price && (!/^\d{1,10}(?:\.\d{1,2})?$/.test(price) || Number(price) <= 0)) throw new Error(`Prețul pentru „${value}” trebuie să fie pozitiv, cu maximum două zecimale.`);
    if (row.sku.trim() && !warehouse) throw new Error('Alege gestiunea SmartBill pentru SKU-ul opțiunii.');
    const color = row.mode === 'Culoare' ? row.color.trim().toUpperCase() : null;
    if (color !== null && !/^#[A-F0-9]{6}$/.test(color)) throw new Error('Alege o culoare sau introdu un cod de forma #087FF5.');
    return { id: row.id, color, attribute, value, price: price || null, sku: row.sku.trim() || null,
      image_indices: (row.mode === 'Fotografii' ? row.photos : []).map(key => images.findIndex(image => image.key === key)).filter(index => index >= 0) };
  });
}

function StockLookup({ token, sku, warehouse }: { token: string; sku: string; warehouse: string }) {
  const [status, setStatus] = useState({ text: '', success: false });
  useEffect(() => {
    if (!sku || !warehouse) return;
    let active = true;
    setStatus({ text: '', success: false });
    const timer = setTimeout(async () => {
      try {
        const result = await shopApi.lookupSmartBillSku(token, sku, warehouse);
        if (!active) return;
        if (result.status === 'verified' && result.match?.id && result.match.code === sku) {
          setStatus({ text: `SmartBill · ${result.match.name} · ${result.stock?.quantity ?? 0} buc. în stoc`, success: true });
        } else setStatus({ text: result.status === 'ambiguous' ? 'Mai multe produse au acest SKU în SmartBill.' : 'SKU negăsit în SmartBill. Verifică literele și cifrele.', success: false });
      } catch {
        if (active) setStatus({ text: 'SmartBill nu a răspuns. Verificarea se reia la salvare.', success: false });
      }
    }, 500);
    return () => { active = false; clearTimeout(timer); };
  }, [token, sku, warehouse]);
  if (!sku) return <Text style={s.note}>Fără SKU propriu se folosește SKU-ul produsului și același stoc.</Text>;
  if (!warehouse) return <Text style={[s.note, s.error]}>Alege gestiunea SmartBill din partea de sus a formularului.</Text>;
  return <Text accessibilityLiveRegion="polite" style={[s.note, !!status.text && (status.success ? s.success : s.error)]}>{status.text || 'Se verifică în SmartBill…'}</Text>;
}

type Props = {
  draft: VariantDraft; images: Photo[]; price: string; sku: string; token?: string | null;
  warehouse: string; onChange: (draft: VariantDraft) => void;
};

export default function VariantEditor({ draft, images, price, sku, warehouse, token, onChange }: Props) {
  const { rows, attribute } = draft;
  const [expanded, setExpanded] = useState(!!rows.length);
  const [index, setIndex] = useState(0);
  const tabs = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const active = Math.max(0, Math.min(index, rows.length - 1));
  const row = rows[active];
  const photo = (key: string) => images.find(item => item.key === key);
  const photos = row?.photos.filter(key => photo(key)) || [];
  const patch = (change: Partial<DraftRow>) => onChange({ ...draft, rows: rows.map((item, i) => i === active ? { ...item, ...change } : item) });
  const add = () => {
    if (rows.length >= 60) return;
    onChange({ attribute, rows: [...rows, { value: '', sku: '', price: '', photos: [], color: '', mode: /culoare|culori/i.test(attribute) ? 'Culoare' : 'Fotografii' }] });
    setIndex(rows.length);
    setExpanded(true);
    requestAnimationFrame(() => tabs.current?.scrollToEnd({ animated: true }));
  };
  const remove = () => {
    onChange({ attribute, rows: rows.filter((_, i) => active !== i) });
    setIndex(Math.max(0, active - 1));
  };
  return <View style={s.card}>
    <View style={s.heading}>
      <TouchableOpacity style={s.titleRow} accessibilityState={{ expanded: expanded && !!row }} onPress={() => row ? setExpanded(!expanded) : add()}>
        <View style={s.square}><Layers size={19} color={blue} /></View>
        <View style={s.flex}><Text style={s.title}>Opțiuni produs</Text>
          <Text style={s.note} numberOfLines={1}>{row ? `${attribute.trim() || 'Atribut'} · ${rows.length} ${rows.length === 1 ? 'opțiune' : 'opțiuni'}` : 'Culoare, mărime sau set'}</Text></View>
        {row && (expanded ? <ChevronUp size={17} color={blue} /> : <ChevronDown size={17} color={blue} />)}
      </TouchableOpacity>
      <TouchableOpacity disabled={rows.length >= 60} style={s.add} accessibilityLabel="Adaugă opțiune" onPress={add}>
        <Plus size={16} color="#fff" /><Text style={[s.blueLabel, s.white]}>Adaugă</Text>
      </TouchableOpacity>
    </View>
    {expanded && row && <View style={s.body}>
      <ProductLabel icon={Layers}>Atribut afișat în magazin</ProductLabel>
      <ProductInput accessibilityLabel="Atribut" value={attribute} maxLength={48} placeholder="Ex. Configurație set" placeholderTextColor={muted} onChangeText={text => onChange({ ...draft, attribute: text })} />
      <ScrollView horizontal ref={tabs} keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={s.list}>
        {rows.map((entry, i) => {
          const first = entry.mode === 'Fotografii' && entry.photos.map(photo).find(Boolean);
          return <TouchableOpacity key={entry.id || i} style={[s.tab, i === active && s.selected]} onPress={() => setIndex(i)} accessibilityState={{ selected: i === active }}>
            {first ? <Image source={{ uri: first.preview_uri }} style={s.thumb} /> : entry.mode === 'Culoare' && /^#[a-f0-9]{6}$/i.test(entry.color) ? <View style={[s.dot, { backgroundColor: entry.color }]} /> : <Text style={s.index}>{i + 1}</Text>}
            <Text style={[s.tabText, i === active && s.blueLabel]} numberOfLines={1}>{entry.value || `Opțiunea ${i + 1}`}</Text>
          </TouchableOpacity>;
        })}
      </ScrollView>
      <ProductLabel icon={Type}>Denumire opțiune</ProductLabel>
      <View style={s.line}>
        <ProductInput style={s.flex} accessibilityLabel="Denumire opțiune" value={row.value} maxLength={96} placeholder="Ex. 2 acumulatori + încărcător" placeholderTextColor={muted} onChangeText={value => patch({ value })} />
        <TouchableOpacity onPress={remove} style={s.trash} accessibilityLabel="Elimină opțiunea"><Trash2 size={17} color="#b52741" /></TouchableOpacity>
      </View>
      <View style={s.line}>
        <View style={s.half}><ProductLabel icon={Banknote}>Preț · opțional</ProductLabel>
          <ProductInput accessibilityLabel="Preț opțiune" keyboardType="decimal-pad" value={row.price} placeholder={price || 'Preț produs'} placeholderTextColor={muted} onChangeText={text => patch({ price: text })} /></View>
        <View style={s.half}><ProductLabel icon={Hash}>SKU · opțional</ProductLabel>
          <ProductInput accessibilityLabel="SKU opțiune" autoCapitalize="none" autoCorrect={false} maxLength={80} value={row.sku} placeholder={sku || 'SKU produs'} placeholderTextColor={muted} onChangeText={text => patch({ sku: text })} /></View>
      </View>
      <StockLookup token={token || ''} sku={row.sku.trim()} warehouse={warehouse} />
      <View style={s.divider} />
      <ProductLabel icon={Eye}>Afișare în magazin</ProductLabel>
      <View style={s.modes}>{modes.map((mode, i) => {
        const ModeIcon = [PhotoIcon, Palette, Type][i];
        const selected = row.mode === mode;
        return <TouchableOpacity key={mode} accessibilityState={{ selected }} style={[s.mode, selected && s.modeActive]} onPress={() => patch({ mode })}>
          <ModeIcon size={16} color={selected ? blue : muted} /><Text style={[s.modeText, selected && { color: blue }]}>{mode}</Text>
        </TouchableOpacity>;
      })}</View>
      {row.mode === 'Culoare' ? <>
        <View style={s.palette}>{palette.map(([label, color]) => <TouchableOpacity key={color} style={[s.swatch, color === row.color && s.swatchActive]}
          accessibilityLabel={label} accessibilityState={{ selected: color === row.color }}
          onPress={() => patch({ color, value: !row.value || palette.some(([name]) => name === row.value) ? label : row.value })}>
          <View style={[s.dot, { backgroundColor: color }]} />
        </TouchableOpacity>)}</View>
        <View style={s.line}><Text style={[s.label, s.flex]}>Culoare personalizată</Text>
          <ProductInput accessibilityLabel="Cod culoare" autoCapitalize="characters" autoCorrect={false} style={s.hex} placeholder="#087FF5" maxLength={7} placeholderTextColor={muted}
            value={row.color} onChangeText={value => patch({ color: value ? '#' + value.replace(/[^0-9a-f]/gi, '').toUpperCase() : '' })} />
        </View>
      </> : row.mode === 'Doar text' ? <Text style={s.note}>Galeria produsului rămâne neschimbată.</Text> : <>
      <Text style={s.note}>{!images.length ? 'Adaugă fotografii în galeria de mai sus.' : photos.length ? 'Apasă pe stea pentru a schimba fotografia principală.' : 'Poți selecta mai multe. Fără selecție se afișează galeria produsului.'}</Text>
      {!!images.length && <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={s.list}>
        {images.map((image, i) => {
          const pos = photos.indexOf(image.key);
          const others = photos.filter(key => key !== image.key);
          return <View style={[s.photo, pos >= 0 && s.selected]} key={image.key}>
            <TouchableOpacity accessibilityLabel={`Fotografia ${i + 1}`} accessibilityState={{ selected: pos >= 0 }} onPress={() => patch({ photos: pos >= 0 ? others : [...photos, image.key] })}>
              <Image source={{ uri: image.preview_uri }} style={s.image} />
              {pos >= 0 && <View style={s.tick}><Check size={12} color="#fff" /></View>}
            </TouchableOpacity>
            {pos >= 0 && <TouchableOpacity accessibilityLabel={`Fotografia ${i + 1} principală`} accessibilityState={{ selected: pos === 0 }} style={[s.cover, pos === 0 && s.primary]} onPress={() => patch({ photos: [image.key, ...others] })}>
              <Star size={15} color={pos === 0 ? '#fff' : blue} fill={pos === 0 ? '#fff' : 'transparent'} />
            </TouchableOpacity>}
          </View>;
        })}
      </ScrollView>}
      </>}
    </View>}
  </View>;
}

const blue = '#0765c6';
const muted = '#59718b';
const line = '#d7e4f0';
const s = StyleSheet.create({
  card: { borderWidth: 1, borderColor: line, borderRadius: 16, backgroundColor: '#fff', marginVertical: 12 },
  heading: { flexDirection: 'row', alignItems: 'center', padding: 11, gap: 8 },
  titleRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  square: { width: 34, height: 34, borderRadius: 11, backgroundColor: '#edf6ff', alignItems: 'center', justifyContent: 'center' },
  title: { color: '#152e49', fontSize: 14, fontWeight: '700' },
  flex: { flex: 1 }, half: { flex: 1, gap: 6, minWidth: 0 }, note: { color: muted, fontSize: 12, lineHeight: 17 },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: '#096ee1', borderRadius: 11, paddingHorizontal: 9, minHeight: 40 },
  blueLabel: { fontWeight: '700', fontSize: 13, color: blue },
  body: { padding: 14, borderTopWidth: 1, borderColor: line, gap: 9 },
  label: { fontSize: 13, fontWeight: '600', color: '#25405e' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  list: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 4 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 11, padding: 6, paddingRight: 10, borderWidth: 1, borderColor: line, maxWidth: 196 },
  selected: { backgroundColor: '#eff7ff', borderColor: '#0979f5' },
  thumb: { height: 30, width: 30, resizeMode: 'contain', borderRadius: 6, backgroundColor: '#fff' },
  tabText: { flexShrink: 1, fontSize: 13, fontWeight: '600', color: '#244260' },
  index: { color: blue, backgroundColor: '#e1efff', textAlign: 'center', fontWeight: '700', minWidth: 28, lineHeight: 30, borderRadius: 7 },
  trash: { width: 44, height: 44, borderRadius: 10, backgroundColor: '#fff2f4', alignItems: 'center', justifyContent: 'center' },
  error: { color: '#b52741' }, success: { color: '#087351' },
  photo: { overflow: 'hidden', borderRadius: 12, borderWidth: 1, borderColor: line },
  image: { width: 100, height: 80, resizeMode: 'contain', backgroundColor: '#fff' },
  tick: { position: 'absolute', top: 4, right: 4, borderRadius: 12, padding: 4, backgroundColor: blue },
  divider: { height: 1, marginVertical: 4, backgroundColor: '#e6eef7' },
  modes: { flexDirection: 'row', backgroundColor: '#eff4f9', padding: 4, borderRadius: 13 },
  mode: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, height: 51, borderRadius: 10 },
  modeText: { color: muted, fontSize: 12, fontWeight: '600' },
  modeActive: { backgroundColor: '#fff', borderWidth: 1, borderColor: line },
  palette: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8, marginVertical: 6 },
  dot: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: '#15365c24' },
  swatch: { width: '16.66%', alignItems: 'center', justifyContent: 'center', minHeight: 42, borderRadius: 12, borderWidth: 1, borderColor: 'transparent' },
  swatchActive: { backgroundColor: '#e7f2ff', borderColor: '#087ff5' },
  hex: { minWidth: 108, textAlign: 'center' },
  cover: { position: 'absolute', left: 3, bottom: 3, borderRadius: 18, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', width: 34, height: 34, borderWidth: 1, borderColor: line },
  primary: { backgroundColor: blue }, white: { color: '#fff' },
});
