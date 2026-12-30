import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Globe2, Pencil, Plus, RefreshCw, Save, Star, Trash2, Truck, X } from 'lucide-react-native';
import { Colors, Theme } from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';
import { shopApi, ShopProductSource, ShopShippingMethod, type ShopPaymentSettings } from '@/services/shopApi';
import { shippingPayload } from '@/shared/payments';
import { ShippingPayments } from './ShippingPayments';
import { categoryIconChanges, categoryIconDraft, type CategoryIconDraft } from '@/shared/catalog';
import { IconLibrary, IconPicture } from './ShopCatalogManager';

type SourceForm = Omit<ShopProductSource, 'id'> & { id: string | null };
const emptySource = (): SourceForm => ({ id: null, name: '', domain: '', base_url: '', is_default: false, is_active: true, sort_order: 0, product_count: 0 });

export function ShopProductSourcesManager() {
  const { token } = useAuth();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<ShopProductSource[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncingSource, setSyncingSource] = useState<string | null>(null);
  const [form, setForm] = useState<SourceForm | null>(null);
  const load = useCallback(async () => { if (!token) return; setLoading(true); try { const nextItems = await shopApi.listProductSources(token); setItems(Array.isArray(nextItems) ? nextItems : []); } catch (error) { Alert.alert('Eroare', error instanceof Error ? error.message : 'Sursele nu au putut fi incarcate.'); } finally { setLoading(false); } }, [token]);
  useEffect(() => { void load(); }, [load]);
  const save = async () => {
    if (!token || !form || saving) return;
    if (!form.name.trim() || !form.domain.trim()) { Alert.alert('Campuri obligatorii', 'Completeaza numele si domeniul sursei.'); return; }
    setSaving(true);
    try {
      const payload = { ...form, name: form.name.trim(), domain: form.domain.trim(), base_url: form.base_url.trim() || `https://${form.domain.trim()}` };
      if (form.id) await shopApi.updateProductSource(token, form.id, payload);
      else await shopApi.createProductSource(token, payload);
      setForm(null); await load();
    } catch (error) { Alert.alert('Nu s-a putut salva', error instanceof Error ? error.message : 'Incearca din nou.'); } finally { setSaving(false); }
  };
  const remove = (item: ShopProductSource) => Alert.alert('Stergi sursa?', item.domain, [{ text: 'Renunta', style: 'cancel' }, { text: 'Sterge', style: 'destructive', onPress: async () => { if (!token) return; try { await shopApi.deleteProductSource(token, item.id); await load(); } catch (error) { Alert.alert('Nu s-a putut sterge', error instanceof Error ? error.message : 'Incearca din nou.'); } } }]);
  const toggleSource = async (item: ShopProductSource, isActive: boolean) => {
    if (!token || saving) return;
    setSaving(true);
    setItems((current) => current.map((source) => source.id === item.id ? { ...source, is_active: isActive, is_default: isActive ? source.is_default : false } : source));
    try {
      await shopApi.updateProductSource(token, item.id, { ...item, is_active: isActive, is_default: isActive ? item.is_default : false });
      await load();
    } catch (error) {
      await load();
      Alert.alert('Nu s-a putut schimba vizibilitatea', error instanceof Error ? error.message : 'Incearca din nou.');
    } finally { setSaving(false); }
  };
  const syncBoomagStock = async (item: ShopProductSource) => {
    if (!token || syncingSource || item.domain !== 'boomag.ro') return;
    setSyncingSource(`${item.id}:stock`);
    try {
      const result = await shopApi.syncBoomagStock(token);
      Alert.alert('Preturile si stocul Boomag sunt actualizate', `${result.matched_products} produse gasite din ${result.feed_products} pozitii din feed.\n${result.prices_synced} preturi verificate · ${result.prices_changed} modificate\n${result.stocks_changed} stocuri modificate`);
      await load();
    } catch (error) {
      Alert.alert('Preturile si stocul nu s-au putut actualiza', error instanceof Error ? error.message : 'Incearca din nou.');
    } finally { setSyncingSource(null); }
  };
  if (loading) return <Loading text="Se incarca sursele..." />;
  return <View style={styles.pageContent}>
    <View style={styles.intro}><View style={styles.introIcon}><Globe2 size={25} color="#087FF5" /></View><View style={styles.introCopy}><Text style={styles.introTitle}>Surse de aprovizionare</Text><Text style={styles.introText}>Switch-ul fiecărei surse afișează sau ascunde toate produsele ei pe website. Produsele rămân salvate în CRM.</Text></View><TouchableOpacity style={styles.add} onPress={() => setForm(emptySource())}><Plus size={19} color={Colors.white} /></TouchableOpacity></View>
    {items.map((item) => <View key={item.id}>{<View style={styles.rowCard}><View style={[styles.rowIcon, !item.is_active && styles.inactive]}>{item.is_default ? <Star size={19} color="#F59E0B" fill="#F59E0B" /> : <Globe2 size={19} color="#087FF5" />}</View><View style={styles.rowCopy}><View style={styles.rowTitleLine}><Text style={styles.rowTitle}>{item.name}</Text>{item.is_default ? <Text style={styles.defaultBadge}>IMPLICITA</Text> : null}{!item.is_active ? <Text style={styles.offBadge}>ASCUNSA PE SITE</Text> : null}</View><Text style={styles.rowMeta}>{item.domain}</Text><Text numberOfLines={1} style={styles.rowDescription}>{item.is_active ? 'Produsele sunt vizibile pe website' : 'Produsele sunt pastrate doar in CRM'}</Text></View><View style={styles.sourceVisibility}><Text style={styles.sourceCount}>{item.product_count} {item.product_count === 1 ? 'produs' : 'produse'}</Text><Switch disabled={saving} value={item.is_active} onValueChange={(value) => void toggleSource(item, value)} trackColor={{ false: '#DEE8F0', true: Colors.orangeMid }} thumbColor={item.is_active ? Colors.orange : '#8A8A8A'} /></View><TouchableOpacity style={styles.iconButton} onPress={() => setForm({ ...item })}><Pencil size={17} color="#087FF5" /></TouchableOpacity><TouchableOpacity style={[styles.iconButton, styles.dangerButton]} onPress={() => remove(item)}><Trash2 size={17} color={Colors.error} /></TouchableOpacity></View>}{item.domain === 'boomag.ro' ? <TouchableOpacity style={styles.taxonomySync} disabled={Boolean(syncingSource)} onPress={() => void syncBoomagStock(item)}>{syncingSource === `${item.id}:stock` ? <ActivityIndicator color={Colors.orange} /> : <RefreshCw size={17} color={Colors.orange} />}<View style={styles.taxonomySyncCopy}><Text style={styles.taxonomySyncTitle}>{syncingSource === `${item.id}:stock` ? 'Se actualizeaza preturile si stocul...' : 'Actualizeaza preturile si stocul'}</Text><Text style={styles.taxonomySyncText}>Preturi furnizor, diferenta comerciala si stoc online din feedul Boomag</Text></View></TouchableOpacity> : null}</View>)}
    <Modal visible={Boolean(form)} transparent animationType="slide" onRequestClose={() => { if (!saving) setForm(null); }}><View style={styles.backdrop}><View style={[styles.sheet, { paddingBottom: Math.max(20, insets.bottom) }]}><View style={styles.sheetHeader}><View><Text style={styles.sheetKicker}>SURSA PRODUS</Text><Text style={styles.sheetTitle}>{form?.id ? 'Editeaza sursa' : 'Sursa noua'}</Text></View><TouchableOpacity style={styles.close} onPress={() => setForm(null)}><X size={20} color={Colors.textSecondary} /></TouchableOpacity></View>{form ? <><Field label="NUME" value={form.name} onChangeText={(value) => setForm({ ...form, name: value })} placeholder="Ex: Furnizor principal" /><Field label="DOMENIU" value={form.domain} onChangeText={(value) => setForm({ ...form, domain: value.toLowerCase().replace(/^https?:\/\//, '').split('/')[0] })} placeholder="exemplu.ro" autoCapitalize="none" /><Field label="ADRESA DE BAZA" value={form.base_url} onChangeText={(value) => setForm({ ...form, base_url: value })} placeholder="https://exemplu.ro" autoCapitalize="none" /><Toggle title="Sursa vizibila pe site" text="Afiseaza toate produsele acestei surse pe website." value={form.is_active} onChange={(value) => setForm({ ...form, is_active: value, is_default: value ? form.is_default : false })} /><Toggle title="Sursa implicita" text="Este selectata automat la produse noi." value={form.is_default} onChange={(value) => setForm({ ...form, is_default: value, is_active: value ? true : form.is_active })} /><SaveButton saving={saving} label="Salveaza sursa" onPress={save} /></> : null}</View></View></Modal>
  </View>;
}

type ShippingForm = Omit<ShopShippingMethod, 'id'> & { id: string | null; costText: string; returnCostText: string; freeAboveText: string };
const emptyShipping = (): ShippingForm => ({ id: null, name: '', description: '', cost: 0, costText: '0', return_cost: 0, returnCostText: '0', free_above: null, freeAboveText: '', show_free_shipping_banner: false, eta_label: '', is_active: true, sort_order: 0 });

function ShippingSymbol({ symbol, white }: { symbol: CategoryIconDraft; white: boolean }) {
  const [unavailable, setUnavailable] = useState('');
  const hasIcon = symbol.svg || (symbol.uri && symbol.uri !== unavailable);
  return <View style={[styles.shippingSymbol, white && {backgroundColor:'#fff'}]}>
    {hasIcon ? <IconPicture value={symbol} size={42} onError={() => setUnavailable(symbol.uri)} /> : <Truck size={24} color="#0872da" />}
  </View>;
}

export function ShopShippingManager() {
  const { token } = useAuth();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<ShopShippingMethod[]>([]);
  const [payments, setPayments] = useState<ShopPaymentSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<ShippingForm | null>(null);
  const [symbol, setSymbol] = useState<CategoryIconDraft>(() => categoryIconDraft());
  const [picking, setPicking] = useState(false);
  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [nextItems, settings] = await Promise.all([
        shopApi.listShippingMethods(token), shopApi.getPaymentSettings(token).catch(() => null),
      ]);
      setItems(Array.isArray(nextItems) ? nextItems : []);
      setPayments(settings);
    } catch (error) {
      Alert.alert('Eroare', error instanceof Error ? error.message : 'Livrările nu au putut fi încărcate.');
    } finally { setLoading(false); }
  }, [token]);
  useEffect(() => { void load(); }, [load]);
  if (loading) return <Loading text="Se incarca livrarile..." />;
  const open = (item?: ShopShippingMethod) => {
    setSymbol(categoryIconDraft(item));
    setPicking(false);
    setForm(item ? {
      ...item, description: item.description ?? '', eta_label: item.eta_label ?? '',
      return_cost: Number(item.return_cost || 0), costText: String(item.cost), returnCostText: String(item.return_cost || 0),
      freeAboveText: item.free_above === null ? '' : String(item.free_above), show_free_shipping_banner: Boolean(item.show_free_shipping_banner),
    } : emptyShipping());
  };
  const save = async () => {
    if (!token || !form || saving) return;
    if (!form.name.trim()) { Alert.alert('Nume obligatoriu', 'Completeaza numele metodei de livrare.'); return; }
    const freeAbove = form.freeAboveText.trim() ? Number(form.freeAboveText.replace(',', '.')) : null;
    if (form.show_free_shipping_banner && !(Number(freeAbove) > 0)) {
      Alert.alert('Prag obligatoriu', 'Seteaza un prag mai mare de zero pentru bara de livrare gratuita.');
      return;
    }
    const changes = categoryIconChanges(form, symbol);
    let options;
    try {
      if (form.payment_rules && !payments?.shipping_rules_supported) {
        throw new Error('Actualizează API-ul pentru a salva metodele de plată pe livrare.');
      }
      options = shippingPayload(payments, form.name, form.payment_rules, form.is_active);
    } catch (error) {
      Alert.alert('Metode de plată', error instanceof Error ? error.message : 'Verifică opțiunile de plată.');
      return;
    }
    const payload = {
      ...options,
      name: form.name.trim(), description: form.description.trim(), cost: Number(form.costText.replace(',', '.')) || 0,
      return_cost: Number(form.returnCostText.replace(',', '.')) || 0, free_above: freeAbove,
      show_free_shipping_banner: form.show_free_shipping_banner, eta_label: form.eta_label.trim(),
      is_active: form.is_active, sort_order: form.sort_order, icon_background: form.icon_background || 'transparent', ...changes,
    };
    setSaving(true);
    try {
      const saved = form.id ? await shopApi.updateShippingMethod(token, form.id, payload) : await shopApi.createShippingMethod(token, payload);
      if (payload.payment_rules && !saved.payment_rules) {
        Alert.alert('Metoda a fost salvată', 'Serverul nu a preluat metodele de plată. Actualizează API-ul.');
      } else if ((Object.keys(changes).length || form.icon_background === 'white') && !('icon_url' in saved)) {
        Alert.alert('Metoda a fost salvată', 'Pentru iconiță trebuie actualizat API-ul magazinului.');
      }
      setForm(null);
      await load();
    } catch (error) {
      Alert.alert('Nu s-a putut salva', error instanceof Error ? error.message : 'Incearca din nou.');
    } finally {
      setSaving(false);
    }
  };
  const remove = (item: ShopShippingMethod) => Alert.alert('Stergi livrarea?', item.name, [{ text: 'Renunta', style: 'cancel' }, { text: 'Sterge', style: 'destructive', onPress: async () => { if (!token) return; try { await shopApi.deleteShippingMethod(token, item.id); await load(); } catch (error) { Alert.alert('Nu s-a putut sterge', error instanceof Error ? error.message : 'Incearca din nou.'); } } }]);
  return <View style={styles.pageContent}>
    <View style={styles.intro}>
      <View style={[styles.introIcon, { backgroundColor: Theme.colors.state.successSoft }]}><Truck size={25} color="#22C55E" /></View>
      <View style={styles.introCopy}>
        <Text style={styles.introTitle}>Livrări</Text>
        <Text style={[styles.introText, styles.shippingDetail]}>Personalizează metodele, costurile și pragurile de gratuitate.</Text>
      </View>
      <TouchableOpacity accessibilityLabel="Adaugă o metodă de livrare" style={styles.add} onPress={() => open()}><Plus size={19} color={Colors.white} /></TouchableOpacity>
    </View>
    {items.map(item => <View key={item.id} style={styles.rowCard}>
      <ShippingSymbol symbol={categoryIconDraft(item)} white={item.icon_background === 'white'} />
      <View style={styles.rowCopy}>
        <View style={[styles.rowTitleLine, {flexWrap: 'wrap'}]}>
          <Text style={[styles.rowTitle, styles.shippingTitle]}>{item.name}</Text>
          {!item.is_active && <Text style={[styles.offBadge, {fontSize: 10}]}>INACTIVĂ</Text>}
        </View>
        <Text style={[styles.rowMeta, styles.shippingDetail]}>
          {item.cost === 0 ? 'Livrare gratuită' : `Livrare ${item.cost.toFixed(2)} lei`}
          {item.free_above !== null && item.free_above > 0 ? ` · gratuit de la ${item.free_above.toFixed(2)} lei` : ''}
          {item.show_free_shipping_banner ? ' · bară activă' : ''}
        </Text>
        <Text style={[styles.rowDescription, styles.shippingDetail]}>Retur curier {Number(item.return_cost || 0).toFixed(2)} lei · {item.eta_label || item.description}</Text>
      </View>
      <TouchableOpacity accessibilityLabel={'Editează ' + item.name} style={styles.iconButton} onPress={() => open(item)}><Pencil size={17} color="#087FF5" /></TouchableOpacity>
      <TouchableOpacity accessibilityLabel={'Șterge ' + item.name} style={[styles.iconButton, styles.dangerButton]} onPress={() => remove(item)}><Trash2 size={17} color={Colors.error} /></TouchableOpacity>
    </View>)}
    <Modal visible={Boolean(form)} transparent animationType="slide" onRequestClose={() => { if (!saving) setForm(null); }}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { paddingBottom: Math.max(20, insets.bottom) }]}>
          <View style={styles.sheetHeader}>
            <View><Text style={[styles.sheetKicker, {fontSize: 11}]}>LIVRĂRI</Text><Text style={styles.sheetTitle}>{form?.id ? 'Editează livrarea' : 'Livrare nouă'}</Text></View>
            <TouchableOpacity accessibilityLabel="Închide" disabled={saving} style={styles.close} onPress={() => setForm(null)}><X size={20} color={Colors.textSecondary} /></TouchableOpacity>
          </View>
          {form && <ScrollView keyboardShouldPersistTaps="handled">
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Alege iconița metodei de livrare"
              disabled={saving} style={styles.shippingPicker} onPress={() => setPicking(true)}>
              <ShippingSymbol symbol={symbol} white={form.icon_background === 'white'} />
              <View style={styles.rowCopy}>
                <Text style={[styles.rowTitle, styles.shippingTitle]}>Iconița metodei</Text>
                <Text style={[styles.rowDescription, styles.shippingDetail]}>{symbol.label || (symbol.uri ? 'Iconiță personalizată' : 'Camioneta implicită')}</Text>
              </View>
              <Text style={styles.shippingAction}>Alege</Text>
            </TouchableOpacity>
            <View style={styles.shippingOptions}>
              {(['transparent', 'white'] as const).map(bg => {
                const active = bg === (form.icon_background || 'transparent');
                return <TouchableOpacity key={bg} accessibilityRole="radio" accessibilityState={{checked:active}}
                  style={[styles.shippingOption,active && styles.shippingOptionActive]} onPress={() => setForm({...form, icon_background:bg})}>
                  {active && <Check size={16} color="#0872da" />}
                  <Text style={[styles.rowTitle, styles.shippingTitle, active && styles.shippingAction]}>{bg === 'white' ? 'Alb' : 'Fără fundal'}</Text>
                </TouchableOpacity>;
              })}
            </View>
            <Field label="Nume" value={form.name} onChangeText={value => setForm({ ...form, name: value })} placeholder="Curier standard" />
            <Field label="Descriere" value={form.description} onChangeText={value => setForm({ ...form, description: value })} placeholder="Livrare la adresa clientului" />
            <View style={styles.columns}>
              <View style={styles.column}><Field label="Livrare (lei)" value={form.costText} onChangeText={value => setForm({ ...form, costText: value })} keyboardType="decimal-pad" /></View>
              <View style={styles.column}><Field label="Retur prin curier (lei)" value={form.returnCostText} onChangeText={value => setForm({ ...form, returnCostText: value })} keyboardType="decimal-pad" /></View>
            </View>
            <Field label="Livrare gratuită de la (lei)" value={form.freeAboveText} onChangeText={value => setForm({ ...form, freeAboveText: value })} keyboardType="decimal-pad" placeholder="Opțional" />
            <Toggle title="Arată bara pe site" text="Bara animată apare deasupra meniului când pragul este setat." value={form.show_free_shipping_banner} onChange={value => setForm({ ...form, show_free_shipping_banner: value })} />
            <Field label="Termen estimat" value={form.eta_label} onChangeText={value => setForm({ ...form, eta_label: value })} placeholder="1–3 zile lucrătoare" />
            <Toggle title="Livrare activă" text="Este disponibilă pe site." value={form.is_active} onChange={value => setForm({ ...form, is_active: value })} />
            <ShippingPayments name={form.name} settings={payments} rules={form.payment_rules}
              onChange={payment_rules => setForm({ ...form, payment_rules })} />
            <SaveButton saving={saving} label="Salvează livrarea" onPress={save} />
          </ScrollView>}
        </View>
        {form && picking && token && <IconLibrary token={token} shipping guideTitle="Metodă de livrare" value={symbol}
          onChoose={next => {setSymbol(next); setPicking(false);}} onClose={() => setPicking(false)} />}
      </View>
    </Modal>
  </View>;
}

function Loading({ text }: { text: string }) { return <View style={styles.loading}><ActivityIndicator color={Colors.orange} /><Text style={styles.loadingText}>{text}</Text></View>; }
function Field(props: React.ComponentProps<typeof TextInput> & { label: string }) { const { label, ...inputProps } = props; return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput {...inputProps} placeholderTextColor={Colors.textMuted} style={styles.input} /></View>; }
function MaterialSwitch({ value, onChange }: { value: boolean; onChange: (value: boolean) => void }) { return <TouchableOpacity accessibilityRole="switch" accessibilityState={{ checked: value }} activeOpacity={0.82} style={[styles.materialSwitch, value && styles.materialSwitchOn]} onPress={() => onChange(!value)}><View style={[styles.materialThumb, value && styles.materialThumbOn]}>{value && <Check size={11} color="#16352E" />}</View></TouchableOpacity>; }
function Toggle({ title, text, value, onChange }: { title: string; text: string; value: boolean; onChange: (value: boolean) => void }) { return <View style={styles.toggle}><View style={styles.toggleCopy}><Text style={styles.toggleTitle}>{title}</Text><Text style={styles.toggleText}>{text}</Text></View><MaterialSwitch value={value} onChange={onChange} /></View>; }
function SaveButton({ saving, label, onPress }: { saving: boolean; label: string; onPress: () => void }) { return <TouchableOpacity style={[styles.save, saving && styles.disabled]} disabled={saving} onPress={onPress}>{saving ? <ActivityIndicator color={Colors.white} /> : <><Save size={18} color={Colors.white} /><Text style={styles.saveText}>{label}</Text></>}</TouchableOpacity>; }

const styles = StyleSheet.create({
  shippingSymbol: { width: 48, height: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 12 },
  shippingPicker: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 15, padding: 12,
    borderRadius: 16, borderWidth: 1, borderColor: Theme.colors.border.subtle, backgroundColor: '#eaf5ff' },
  shippingOptions: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  shippingOption: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 5, flexDirection: 'row',
    minHeight: 44, backgroundColor: Theme.colors.surface.base, borderRadius: 12, borderWidth: 1, borderColor: Theme.colors.border.default },
  shippingOptionActive: { backgroundColor: '#eff7ff', borderColor: '#0782ef' },
  shippingTitle: { fontSize: 14, flexShrink: 1 },
  shippingDetail: { fontSize: 12, lineHeight: 17, color: '#516a83' },
  shippingAction: { color: '#0872da', fontSize: 14, fontWeight: '600' },
  pageContent: { padding: 16, paddingBottom: 120 }, loading: { minHeight: 280, alignItems: 'center', justifyContent: 'center', gap: 10 }, loadingText: { color: Colors.textSecondary, fontFamily: 'Inter-Regular', fontSize: 11 }, intro: { minHeight: 104, flexDirection: 'row', alignItems: 'center', gap: 13, borderRadius: 23, padding: 16, backgroundColor: Theme.colors.surface.base, marginBottom: 14 }, introIcon: { width: 53, height: 53, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: Theme.colors.surface.brandSoft }, introCopy: { flex: 1 }, introTitle: { color: Colors.textPrimary, fontFamily: 'Inter-Bold', fontSize: 17 }, introText: { color: Colors.textSecondary, fontFamily: 'Inter-Regular', fontSize: 9, lineHeight: 14, marginTop: 4 }, add: { width: 43, height: 43, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: Colors.orange },
  rowCard: { minHeight: 82, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 19, padding: 11, backgroundColor: Theme.colors.surface.base, marginBottom: 8 }, rowIcon: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: Theme.colors.surface.brandSoft }, inactive: { opacity: 0.45 }, rowCopy: { flex: 1, minWidth: 0 }, rowTitleLine: { flexDirection: 'row', alignItems: 'center', gap: 6 }, rowTitle: { color: Colors.textPrimary, fontFamily: 'Inter-SemiBold', fontSize: 12 }, defaultBadge: { color: Theme.colors.state.warningBright, fontFamily: 'Inter-Bold', fontSize: 6, letterSpacing: 0.5 }, offBadge: { color: Theme.colors.state.error, fontFamily: 'Inter-Bold', fontSize: 6, letterSpacing: 0.5 }, rowMeta: { color: Colors.orange, fontFamily: 'Inter-Medium', fontSize: 9, marginTop: 4 }, rowDescription: { color: Colors.textMuted, fontFamily: 'Inter-Regular', fontSize: 8, marginTop: 3 }, sourceVisibility: { alignItems: 'center', gap: 2 }, sourceCount: { color: Colors.textSecondary, fontFamily: 'Inter-SemiBold', fontSize: 7 }, iconButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: Theme.colors.surface.brandSoft }, dangerButton: { backgroundColor: '#EF444412' },
  taxonomySync: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: Theme.colors.border.brandSoft, borderRadius: 18, paddingHorizontal: 15, paddingVertical: 10, marginTop: -1, marginBottom: 12, backgroundColor: Theme.colors.surface.brandSoft }, taxonomySyncCopy: { flex: 1 }, taxonomySyncTitle: { color: Colors.orange, fontFamily: 'Inter-Bold', fontSize: 10 }, taxonomySyncText: { color: Colors.textMuted, fontFamily: 'Inter-Regular', fontSize: 8, lineHeight: 12, marginTop: 3 },
  materialSwitch: { width: 52, height: 32, padding: 4, justifyContent: 'center', borderRadius: 999, borderWidth: 2, borderColor: '#938F99', backgroundColor: Theme.colors.surface.muted }, materialSwitchOn: { alignItems: 'flex-end', borderColor: Theme.colors.brand.secondary, backgroundColor: Theme.colors.brand.secondary }, materialThumb: { width: 16, height: 16, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#CAC4D0' }, materialThumbOn: { width: 24, height: 24, backgroundColor: Theme.colors.surface.brandSoft },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: Theme.colors.overlay.scrim }, sheet: { maxHeight: '88%', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, backgroundColor: Theme.colors.surface.base }, sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 19 }, sheetKicker: { color: Colors.orange, fontFamily: 'Inter-Bold', fontSize: 8, letterSpacing: 1 }, sheetTitle: { color: Colors.textPrimary, fontFamily: 'Inter-Bold', fontSize: 19, marginTop: 3 }, close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: Theme.colors.surface.muted }, field: { marginBottom: 14 }, label: { color: Colors.textSecondary, fontFamily: 'Inter-SemiBold', fontSize: 13, marginBottom: 7 }, input: { minHeight: 50, borderWidth: 1, borderColor: Theme.colors.border.default, borderRadius: 13, paddingHorizontal: 14, color: Colors.textPrimary, backgroundColor: Theme.colors.surface.subtle, fontFamily: 'Inter-Regular', fontSize: 15 }, toggle: { minHeight: 66, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderTopWidth: 1, borderTopColor: Theme.colors.border.subtle, paddingVertical: 9 }, toggleCopy: { flex: 1 }, toggleTitle: { color: Colors.textPrimary, fontFamily: 'Inter-SemiBold', fontSize: 14 }, toggleText: { color: Colors.textSecondary, fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 17, marginTop: 3 }, save: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 16, backgroundColor: Colors.orange, marginTop: 12 }, saveText: { color: Colors.white, fontFamily: 'Inter-SemiBold', fontSize: 14 }, disabled: { opacity: 0.55 }, columns: { flexDirection: 'row', gap: 9 }, column: { flex: 1 },
});
