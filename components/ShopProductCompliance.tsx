import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Box, Check, ChevronDown, ChevronRight, Factory, FileText, ShieldCheck, UserRound, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SHOP_API_BASE } from '@/services/shopApi';
import { asText, fieldsFor, prepare, request, sections, type Config, type Values } from '@/website/cubis-compliance.mjs';

export function useLegalNotice(visible: boolean, id: string | null | undefined, token: string) {
  const [notice, setNotice] = useState({ enabled: true, original: true, busy: false, error: false });
  useEffect(() => {
    let current = true;
    setNotice({ enabled: true, original: true, busy: visible && !!id, error: false });
    if (visible && id) {
      request(SHOP_API_BASE, token, id).then(result => {
        if (!current) return;
        const enabled = 'error' in result || result.showLegalNotice;
        setNotice({ enabled, original: enabled, busy: false, error: 'error' in result });
      });
    }
    return () => { current = false; };
  }, [visible, id, token]);
  return {
    ...notice,
    toggle: (enabled: boolean) => setNotice(value => ({ ...value, enabled })),
    save: async (productId: string) => {
      if (notice.error || notice.busy || notice.enabled === notice.original) return '';
      const result = await request(SHOP_API_BASE, token, '', { productId, showLegalNotice: notice.enabled });
      if ('error' in result) return 'Afișarea garanției nu s-a salvat. ' + result.error;
      return result.showLegalNotice === notice.enabled ? '' : 'Verifică afișarea garanției legale.';
    },
  };
}

type ProductProps = {
  product: { ce_marking_applicable: boolean | null };
  onApply: (values: Values, ce: boolean | null) => void;
  notice: ReturnType<typeof useLegalNotice>;
};

const groups = [Box, Factory, UserRound, FileText];

export default function ShopProductCompliance({ token, local }: { token: string; local?: ProductProps }) {
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  const [config, setConfig] = useState<Config>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(0);
  const [ce, setCe] = useState<boolean | null>(null);
  const [values, setValues] = useState<Values>({});
  const individual = !!local;
  const localValues = () => {
    const source = new Map<string, unknown>(Object.entries(local?.product || {}));
    return Object.fromEntries(fieldsFor(true).map(field => [field.key, asText(source.get(field.key))]));
  };
  const count = local ? Object.values(localValues()).filter(Boolean).length + Number(local.product.ce_marking_applicable !== null) : 0;
  const notice = local?.notice;
  const launch = () => {
    setOpen(local ? 0 : 3);
    setConfig(undefined);
    setError('');
    setCe(local?.product.ce_marking_applicable ?? null);
    setValues(local ? localValues() : {});
    setLoading(true);
    setVisible(true);
  };
  useEffect(() => {
    if (!visible) return;
    let active = true;
    request(SHOP_API_BASE, token).then(result => {
      if (!active) return;
      setLoading(false);
      if ('error' in result) return setError(result.error);
      setConfig(result);
      if (!individual) setValues(Object.fromEntries(Object.entries(result.defaults).map(([key, value]) => [key, asText(value)])));
    });
    return () => { active = false; };
  }, [visible, token, individual]);

  const dismiss = () => { if (!saving) setVisible(false); };
  const submit = async () => {
    try {
      if (local) {
        local.onApply(prepare(values, true), ce);
      } else {
        if (!config) return;
        const defaults = prepare(values, false);
        setSaving(true);
        const result = await request(SHOP_API_BASE, token, '', { defaults, version: config.version });
        if ('error' in result) return setError(result.error);
        Alert.alert('Conformitate', 'Datele generale au fost salvate.');
      }
      setVisible(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Verifică datele introduse.');
    } finally { setSaving(false); }
  };

  return <>
    {notice ? <View style={s.card}>
      <View style={s.row}>
        <ShieldCheck color="#066cdf" size={20} />
        <View style={s.fill}><Text style={s.bold}>Afișează garanția legală</Text>
          <Text style={s.hint}>{notice.busy ? 'Se verifică afișarea…' : notice.error ? 'Setare indisponibilă. Redeschide produsul.' : notice.enabled ? 'Afișul UE apare pe pagina produsului.' : 'Ascuns doar pe pagina acestui produs.'}</Text>
        </View>
        <Switch accessibilityLabel="Afișează garanția legală" disabled={notice.busy || notice.error} value={notice.enabled} onValueChange={notice.toggle}
          trackColor={{ true: '#0873e8', false: '#bac9db' }} thumbColor="#fff" />
      </View>
      <Pressable onPress={launch} accessibilityRole="button" style={[s.row, s.border]}>
        <FileText size={20} color="#066cdf" /><View style={s.fill}><Text style={s.bold}>Conformitate produs</Text>
          <Text style={s.hint}>{count ? count === 1 ? 'Un câmp personalizat' : count + ' câmpuri personalizate' : 'Folosește datele generale'}</Text>
        </View><ChevronRight size={19} color="#0766d2" />
      </Pressable>
    </View> : <Pressable accessibilityRole="button" accessibilityLabel="Conformitate generală produse" onPress={launch} style={s.tile}>
      <ShieldCheck size={23} color="#086bdc" />
    </Pressable>}
    {visible && <Modal visible transparent animationType="slide" onRequestClose={dismiss}>
      <KeyboardAvoidingView style={[s.backdrop, { paddingTop: insets.top + 10 }]} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable style={StyleSheet.absoluteFill} onPress={dismiss} accessibilityLabel="Închide fereastra" />
        <View style={[s.sheet, { paddingBottom: Math.max(12, insets.bottom) }]}>
          <View style={s.header}>
            <View style={s.badge}><ShieldCheck color="#056bde" size={22} /></View>
            <View style={s.fill}><Text style={s.caption}>{local ? 'Produs individual' : 'Toate produsele'}</Text>
              <Text style={s.heading}>{local ? 'Conformitate produs' : 'Conformitate generală'}</Text></View>
            <Pressable accessibilityRole="button" accessibilityLabel="Închide" style={s.close} onPress={dismiss}><X size={20} color="#344f71" /></Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" style={s.scroll} contentContainerStyle={s.body}>
            <Text style={s.note}>{local ? 'Completează doar ce diferă. Golește un câmp ca să revină la valoarea generală.' : 'Introdu doar date valabile pentru întregul catalog. Câmpurile completate în produs au prioritate.'}</Text>
            {loading ? <ActivityIndicator size="large" color="#086cdf" /> : (local || config) && sections.map((section, index) => {
              if (!local && section.local) return null;
              const Symbol = groups[index];
              const expanded = open === index;
              return <View style={[s.group, expanded && s.activeGroup]} key={section.title}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded }} style={s.row} onPress={() => setOpen(expanded ? -1 : index)}>
                  <Symbol color="#076bdc" size={18}/><Text style={[s.bold, s.fill]}>{section.title}</Text>
                  {expanded ? <ChevronDown color="#076bdc" size={18} /> : <ChevronRight color="#557392" size={17} />}
                </Pressable>
                {expanded && <View style={s.fields}>
                  {section.fields.map(field => {
                    const value = values[field.key] || '';
                    const inherited = local && asText(config?.defaults[field.key]);
                    const multi = field.type === 'text' || field.type === 'links';
                    return <View key={field.key}>
                      <View style={s.labelRow}><Text style={[s.label, s.fill]}>{field.label}</Text>
                        {local && <Text style={s.origin}>{value.trim() ? 'Propriu' : inherited ? 'General' : ''}</Text>}
                      </View>
                      <TextInput value={value} editable={!saving} maxLength={field.max} accessibilityLabel={field.label}
                        placeholder={inherited || (field.type === 'links' ? 'https://…  ·  un link pe rând' : field.type === 'email' ? 'nume@exemplu.ro' : 'Completează dacă se aplică')}
                        placeholderTextColor="#6d8198" style={[s.input, multi && s.multiline]} multiline={multi}
                        autoCapitalize={field.type === 'links' || field.type === 'email' ? 'none' : 'sentences'}
                        keyboardType={field.type === 'email' ? 'email-address' : 'default'}
                        onChangeText={value => setValues(prev => ({ ...prev, [field.key]: value }))} />
                    </View>;
                  })}
                  {section.local && <View><Text style={s.label}>Marcaj CE</Text><View style={s.choices}>
                    {([null, true, false] as const).map((value, i) => <Pressable accessibilityRole="radio" accessibilityState={{ checked: ce === value }} key={i}
                      onPress={() => setCe(value)} style={[s.choice, ce === value && s.selected]}><Text style={ce === value ? s.origin : s.caption}>{['Nespecificat', 'Aplicabil', 'Nu se aplică'][i]}</Text></Pressable>)}
                  </View></View>}
                </View>}
              </View>;
            })}
          </ScrollView>
          {!!error && <Text style={s.error} accessibilityRole="alert">{error}</Text>}
          <View style={s.footer}>
            <Pressable style={s.cancel} onPress={dismiss}><Text style={s.bold}>Renunță</Text></Pressable>
            <Pressable style={[s.save, (saving || loading || !(config || local)) && s.disabled]} disabled={saving || loading || !(config || local)} onPress={submit}>
              {saving ? <ActivityIndicator color="#fff"/> : <Check size={18} color="#fff" />}
              <Text style={s.saveText}>{local ? 'Aplică în produs' : 'Salvează'}</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>}
  </>;
}

const s = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  tile: { width: 44, height: 46, borderRadius: 12, borderWidth: 1, borderColor: '#cde4fc', alignItems: 'center', justifyContent: 'center', backgroundColor: '#eff7ff' },
  card: { borderWidth: 1, borderColor: '#d9e8f7', backgroundColor: '#f7fbff', borderRadius: 14, marginTop: 12 },
  border: { borderTopWidth: 1, borderColor: '#dfe9f3' },
  backdrop: { flex: 1, backgroundColor: 'rgba(10,31,56,0.44)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { maxHeight: '100%', width: '100%', maxWidth: 590, backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 16, borderBottomWidth: 1, borderColor: '#e1ecf5' },
  badge: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: '#e9f4ff' },
  heading: { color: '#113154', fontWeight: '700', fontSize: 18, letterSpacing: -0.5 },
  caption: { color: '#566d89', fontSize: 12, lineHeight: 18 },
  close: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: '#f1f6fc' },
  scroll: { flexShrink: 1 },
  body: { padding: 16, gap: 10 },
  note: { color: '#365674', lineHeight: 19, fontSize: 13, marginBottom: 4 },
  group: { borderRadius: 15, borderWidth: 1, borderColor: '#dfe8f3' },
  activeGroup: { borderColor: '#abcff6' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 13, paddingVertical: 15 },
  bold: { color: '#143251', fontSize: 14, fontWeight: '700' },
  hint: { marginTop: 4, color: '#536e8b', fontSize: 12, lineHeight: 17 },
  fields: { gap: 12, padding: 14, paddingTop: 0 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { color: '#3e5874', fontWeight: '600', fontSize: 13, lineHeight: 18 },
  origin: { color: '#0362cc', fontWeight: '600', fontSize: 12 },
  input: { borderColor: '#cfddeb', borderRadius: 11, color: '#173551', fontSize: 14, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, marginTop: 6, minHeight: 44 },
  multiline: { textAlignVertical: 'top', minHeight: 65, lineHeight: 20 },
  choices: { flexDirection: 'row', marginTop: 6, gap: 5 },
  choice: { flex: 1, minHeight: 42, borderRadius: 9, backgroundColor: '#f4f7fb', alignItems: 'center', justifyContent: 'center' },
  selected: { backgroundColor: '#e6f3ff' },
  footer: { borderTopWidth: 1, borderColor: '#dfebf6', flexDirection: 'row', paddingTop: 13, paddingHorizontal: 16, gap: 10 },
  cancel: { flex: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#d5e4f2', borderRadius: 13 },
  save: { flex: 1.65, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, borderRadius: 13, backgroundColor: '#0669db' },
  saveText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  error: { padding: 14, fontSize: 13, color: '#b02035', backgroundColor: '#fff2f3' },
  disabled: { opacity: 0.55 },
});
