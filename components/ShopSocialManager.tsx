import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Check, ChevronDown, ChevronUp, Eye, Link2, Plus, Search, Trash2, X } from 'lucide-react-native';
import Svg, { Path } from 'react-native-svg';
import { Theme } from '@/constants/colors';
import { SHOP_API_BASE } from '@/services/shopApi';
import { createEditor, filterNetworks, networks, profileUrl, request, type Network, type SocialState } from '../website/cubis-social.mjs';

const { brand, border, surface, text } = Theme.colors;

function Mark({ net, preview = false }: { net: Network; preview?: boolean }) {
  const size = preview ? 18 : 20;
  return <View style={[s.tile, preview ? s.circle : { backgroundColor: net.color + '14' }]}>
    <Svg width={size} height={size} viewBox="0 0 24 24"><Path fill={preview ? text.onBrand : net.color} d={net.path} /></Svg>
  </View>;
}

function Picker({ state, choose, dismiss }: { state: SocialState; choose: (net: Network) => void; dismiss: () => void }) {
  const [query, setQuery] = useState('');
  const results = filterNetworks(query);
  const { width, height } = useWindowDimensions();
  return <Modal transparent animationType="fade" onRequestClose={dismiss} visible>
    <KeyboardAvoidingView style={s.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <Pressable style={StyleSheet.absoluteFill} onPress={dismiss} accessibilityLabel="Închide selectorul" />
      <View style={[s.sheet, { maxHeight: height * 0.88 }]}>
        <View style={s.handle} />
        <View style={s.heading}>
          <Text style={s.title}>Alege rețeaua</Text>
          <TouchableOpacity style={s.close} onPress={dismiss} accessibilityRole="button" accessibilityLabel="Închide">
            <X size={20} color={text.secondary} />
          </TouchableOpacity>
        </View>
        <View style={[s.inputBox, s.search]}>
          <Search size={18} color={text.muted} />
          <TextInput value={query} onChangeText={setQuery} style={s.input} accessibilityLabel="Caută o rețea"
            placeholder="Caută o rețea sau un domeniu" placeholderTextColor={text.muted} autoCorrect={false} autoCapitalize="none" />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.options}>
          {results.map(net => {
            const added = state.rows.some(row => row.network === net.id);
            return <TouchableOpacity accessibilityRole="button" key={net.id} style={[s.option, width < 360 && s.single, added && s.disabled]}
              disabled={added} onPress={() => choose(net)}>
              <Mark net={net} />
              <View style={s.copy}>
                <Text style={s.label}>{net.label}</Text>
                <Text style={s.domain}>{added ? 'Deja adăugat' : net.host}</Text>
              </View>
            </TouchableOpacity>;
          })}
          {!results.length && <Text style={s.hint}>Nicio rețea găsită. Încearcă alt nume.</Text>}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

export default function ShopSocialManager({ token }: { token: string }) {
  const [state, setState] = useState<SocialState>();
  const [picker, setPicker] = useState(false);
  const editor = useRef<ReturnType<typeof createEditor> | null>(null);
  const focused = useRef('');
  const nextInput = useRef<React.ComponentRef<typeof TextInput>>(null);
  useEffect(() => {
    const current = createEditor(draft => request(SHOP_API_BASE, token, draft), setState);
    editor.current = current;
    void current.load();
    return () => { current.dispose(); editor.current = null; };
  }, [token]);
  useEffect(() => {
    if (focused.current) {
      nextInput.current?.focus();
      focused.current = '';
    }
  }, [state?.rows]);

  const choose = (net: Network) => {
    setPicker(false);
    focused.current = net.id;
    editor.current?.add(net.id);
  };

  if (!state || (!state.loaded && state.busy)) return <ActivityIndicator style={s.loading} color={brand.primary} />;
  const { rows, valid, busy, conflict, loaded, saved, error, dirty, canSave } = state;
  const locked = busy || conflict;
  return (
    <View style={s.card}>
      <View style={s.preview}>
        <View style={s.field}><Eye size={20} color="#67c8ff" /><Text style={s.previewTitle}>Previzualizare în subsol</Text></View>
        <View style={s.marks}>
          {valid.length ? valid.map(row => {
            const net = networks.find(item => item.id === row.network)!;
            return <View key={net.id} accessible accessibilityLabel={net.label}><Mark net={net} preview /></View>;
          }) : <Text style={s.caption}>Niciun profil de afișat</Text>}
        </View>
      </View>
      {loaded && <View style={s.form}>
        <View style={s.heading}>
          <Text style={s.title}>Profilurile magazinului</Text>
          {rows.length < networks.length && <TouchableOpacity style={s.add} disabled={locked} onPress={() => setPicker(true)}
            accessibilityRole="button" accessibilityLabel="Adaugă profil">
            <Plus color={text.onBrand} size={18} /><Text style={s.addText}>Adaugă</Text>
          </TouchableOpacity>}
        </View>
        <Text style={s.intro}>Adaugă linkurile publice și alege ordinea iconițelor.</Text>
        {!rows.length && !locked && <View style={s.quick}>
          {networks.slice(0, 5).map(net => <TouchableOpacity accessibilityRole="button" accessibilityLabel={net.label}
            key={net.id} style={s.shortcut} onPress={() => choose(net)}><Mark net={net} /></TouchableOpacity>)}
        </View>}
        {rows.map(({ network, url }, index) => {
          const net = networks.find(item => item.id === network)!;
          const invalid = !!url && !profileUrl(network, url);
          return <View key={network} style={s.row}>
            <View style={s.heading}>
              <View style={[s.field, s.copy]}><Mark net={net} /><Text style={s.label}>{net.label}</Text></View>
              <View style={s.tools}>
                {[-1, 1].map(offset => {
                  const disabled = locked || !rows[index + offset];
                  const Icon = offset < 0 ? ChevronUp : ChevronDown;
                  return <TouchableOpacity key={offset} style={s.tool} accessibilityRole="button"
                    accessibilityLabel={'Mută ' + net.label + (offset < 0 ? ' mai sus' : ' mai jos')}
                    disabled={disabled} onPress={() => editor.current?.move(network, offset)}>
                    <Icon color={disabled ? border.strong : text.secondary} size={20} />
                  </TouchableOpacity>;
                })}
                <TouchableOpacity style={[s.tool, s.remove]} accessibilityRole="button" accessibilityLabel={'Elimină ' + net.label}
                  onPress={() => editor.current?.remove(network)} disabled={locked}>
                  <Trash2 color="#b52a43" size={18} />
                </TouchableOpacity>
              </View>
            </View>
            <View style={[s.inputBox, invalid && s.invalid]}>
              <Link2 size={17} color={text.muted} />
              <TextInput ref={focused.current === network ? nextInput : undefined} value={url}
                onChangeText={value => editor.current?.set(network, value)}
                accessibilityLabel={'Adresă ' + net.label} placeholder={'https://' + net.example}
                placeholderTextColor={text.muted} autoCapitalize="none" autoCorrect={false} keyboardType="url"
                editable={!locked} style={s.input} />
            </View>
            {network === 'olx' && (!url || invalid) ?
              <Text style={[s.hint, invalid && s.error]}>Lipește linkul profilului OLX sau adresa mini-site-ului, de exemplu magazin.olx.ro.</Text> :
              invalid && <Text style={[s.hint, s.error]}>Folosește adresa profilului, de exemplu {net.example}</Text>}
          </View>;
        })}
      </View>}
      {picker && <Picker state={state} choose={choose} dismiss={() => setPicker(false)} />}
      <View style={s.actions}>
        <Text accessibilityLiveRegion="polite" style={[s.hint, !!error && s.error]}>{error || (saved ? 'Profilurile au fost salvate.' :
          valid.length < rows.length ? 'Completează adresele pentru a salva.' : dirty ? 'Modificări nesalvate' : 'Doar profilurile salvate apar pe site.')}</Text>
        <View style={s.field}>
          {conflict || !loaded ?
            <TouchableOpacity style={s.save} accessibilityRole="button" disabled={busy} onPress={() => editor.current?.load()}>
              <Text style={s.white}>Reîncarcă</Text>
            </TouchableOpacity> :
            <>
              {dirty && <TouchableOpacity style={s.reset} disabled={busy} accessibilityRole="button" onPress={() => editor.current?.reset()}>
                <Text style={[s.label, s.blue]}>Renunță</Text>
              </TouchableOpacity>}
              <TouchableOpacity style={[s.save, !canSave && s.disabled]} accessibilityRole="button" disabled={!canSave}
                onPress={() => editor.current?.save()}>
                {busy ? <ActivityIndicator color={text.onBrand} /> : <Check size={18} color={text.onBrand} />}
                <Text style={s.white}>Salvează</Text>
              </TouchableOpacity>
            </>}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  loading: { margin: 32 },
  card: { margin: 12, borderWidth: 1, borderColor: border.default, borderRadius: 18, overflow: 'hidden', backgroundColor: surface.base },
  preview: { padding: 18, backgroundColor: '#103767', gap: 14 },
  previewTitle: { fontWeight: '600', fontSize: 15, color: text.onBrand },
  caption: { fontSize: 13, color: '#c4e1fc' },
  marks: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  circle: { borderRadius: 18, backgroundColor: '#ffffff25' },
  form: { padding: 16, paddingBottom: 4 },
  title: { flexShrink: 1, fontSize: 17, fontWeight: '700', color: text.primary },
  hint: { fontSize: 13, lineHeight: 19, color: text.secondary },
  intro: { marginTop: 6, marginBottom: 16, fontSize: 13, lineHeight: 19, color: text.secondary },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  add: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, borderRadius: 11, backgroundColor: brand.primaryAction, minHeight: 40 },
  addText: { color: text.onBrand, fontSize: 13, fontWeight: '600' },
  quick: { flexDirection: 'row', gap: 7, justifyContent: 'space-between', marginBottom: 14 },
  shortcut: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 48, borderWidth: 1, borderColor: border.subtle, borderRadius: 12 },
  overlay: { flex: 1, backgroundColor: '#0c264975', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, paddingTop: 10, backgroundColor: surface.base, width: '100%', maxWidth: 608, alignSelf: 'center' },
  handle: { width: 44, height: 4, backgroundColor: border.strong, borderRadius: 3, alignSelf: 'center', marginBottom: 10 },
  close: { width: 40, height: 40, borderRadius: 12, backgroundColor: surface.muted, alignItems: 'center', justifyContent: 'center' },
  search: { marginVertical: 14 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, paddingBottom: 24 },
  option: { flexDirection: 'row', flexBasis: '48%', padding: 9, gap: 8, minHeight: 60, borderWidth: 1, borderColor: border.default, borderRadius: 12, alignItems: 'center' },
  single: { flexBasis: '100%' },
  copy: { flex: 1 },
  domain: { marginTop: 3, fontSize: 12, color: text.secondary },
  label: { fontSize: 14, fontWeight: '600', color: text.primary, flexShrink: 1 },
  blue: { color: brand.primaryText },
  row: { gap: 10, paddingVertical: 13, borderTopWidth: 1, borderColor: border.subtle },
  field: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tools: { flexDirection: 'row', gap: 2, alignItems: 'center' },
  tool: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  remove: { borderRadius: 11, backgroundColor: '#fff3f4' },
  inputBox: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12, borderRadius: 11, borderWidth: 1,
    borderColor: border.default, backgroundColor: surface.subtle },
  input: { flex: 1, minWidth: 0, fontSize: 14, minHeight: 46, color: text.primary },
  invalid: { borderColor: '#df687b' },
  error: { color: '#b52a43' },
  actions: { padding: 16, borderTopWidth: 1, borderColor: border.subtle, gap: 10, backgroundColor: surface.subtle },
  reset: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, minHeight: 46, backgroundColor: surface.brandSoft, borderRadius: 11 },
  save: { flexDirection: 'row', gap: 7, flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 46, borderRadius: 11, backgroundColor: brand.primaryAction },
  white: { color: text.onBrand, fontWeight: '700', fontSize: 15 },
  disabled: { opacity: 0.55 },
});
